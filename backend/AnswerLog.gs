const ANSWER_FIELDS_ = 'eventId answeredAt submittedAt accountKey classGroup questionId category conceptKey mode sessionId attemptType selectedIndex correctIndex isCorrect confidence durationMs hintUsed explanationViewed questionHash'.split(' ');
const STAT_FIELDS_ = 'questionId category conceptKey attempts correct opt0 opt1 opt2 opt3 totalDurationMs sureCount unsureCount guessCount lastAnsweredAt updatedAt'.split(' ');
const REPORT_FIELDS_ = 'reportId reportedAt questionId category reason comment accountKey classGroup mode selectedIndex status handledAt resolution rewardPaidAt'.split(' ');
const ANSWER_MODES_ = ['daily','practice','campaign','world_boss','pvp','assignment','review','pet_room'];
const REPORT_REWARD_COINS_ = 100;
const REPORT_REASONS_ = ['答案可能有誤','題目或圖片不清楚','解釋或回饋有誤','其他'];
const eventIdPattern_ = /^[a-zA-Z0-9_-]{16,80}$/;
function optionIndex_(v) { return Number.isInteger(v) && v >= 0 && v <= 3; }
function logTable_(doc,name,fields) {
  const sheet = doc.getSheetByName(name) || doc.insertSheet(name);
  if (!sheet.getLastRow()) sheet.getRange(1,1,1,fields.length).setValues([fields]);
  return sheet;
}
function logClass_(user) {
  const match = String(user.name).match(/^([456])[A-Z]\d+/i);
  return match ? 'F.' + match[1] : '';
}
function validQuestionId_(id) { return typeof id === 'string' && /^[\w. -]{1,160}$/.test(id); }
function questionFeedback_(ids) {
  if (!Array.isArray(ids) || ids.length > 100) return jsonOut({result:'error'});
  const wanted = new Set(ids.filter(validQuestionId_));
  const pool = SpreadsheetApp.openById(SHEET_ID).getSheetByName('MCQ_Pool');
  const headers = pool.getRange(1,1,1,pool.getLastColumn()).getValues()[0];
  const keys = ['feedback_status'];
  for (let i=0;i<4;i++) keys.push('feedback_'+i,'misconception_'+i);
  const columns = keys.map(k=>headers.indexOf(k));
  const result = {};
  if (pool.getLastRow()>1 && !columns.includes(-1) && headers.includes('id')) {
    const count = pool.getLastRow()-1;
    const ids = pool.getRange(2,headers.indexOf('id')+1,count,1).getValues();
    const start = Math.min(...columns);
    const matches = ids.map(([id],i)=>({id:String(id),i})).filter(r=>wanted.has(r.id));
    if (matches.length) {
      const first=matches[0].i, last=matches[matches.length-1].i;
      const data=pool.getRange(first+2,start+1,last-first+1,Math.max(...columns)-start+1).getValues();
      for (const {id,i} of matches) {
        const row=data[i-first];
        if (row[columns[0]-start]===feedbackStatus) result[id]=Object.fromEntries(keys.map((k,j)=>[k,row[columns[j]-start]]));
      }
    }
  }
  return jsonOut({result:'success',questions:result});
}
// Stage absolute ranges before writing either table. A retry under the script
// lock replays the same cells even if Apps Script stopped between the two writes.
const journalKey_='answer-write-v1';
function writeLogRange_(sheet,start,rows) {
  const end=start+rows.length-1;
  if (end>sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(),end-sheet.getMaxRows());
  sheet.getRange(start,1,rows.length,rows[0].length).setValues(rows.map(row=>row.map(value=>
    typeof value==='string' && /^[=+@'-]/.test(value) ? "'"+value : value)));
}
function recoverAnswerWrite_(doc,properties) {
  const count=Number(properties.getProperty(journalKey_) || 0);
  if (!count) return;
  let encoded='';
  for (let i=0;i<count;i++) encoded+=properties.getProperty(journalKey_+i);
  const json=Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(encoded),'application/gzip')).getDataAsString();
  for (const {name,start,rows} of JSON.parse(json)) writeLogRange_(doc.getSheetByName(name),start,rows);
  SpreadsheetApp.flush();
  properties.deleteProperty(journalKey_);
  for (let i=0;i<count;i++) properties.deleteProperty(journalKey_+i);
}
function commitAnswerWrite_(doc,properties,requests) {
  const blob=Utilities.gzip(Utilities.newBlob(JSON.stringify(requests),'application/json'));
  const chunks=Utilities.base64Encode(blob.getBytes()).match(/.{1,8000}/g);
  properties.setProperties(Object.fromEntries(chunks.map((chunk,i)=>[journalKey_+i,chunk])));
  properties.setProperty(journalKey_,String(chunks.length));
  recoverAnswerWrite_(doc,properties);
}
function submitAnswerLog_(doc,user,events) {
  if (!Array.isArray(events) || events.length>100) return jsonOut({result:'error',error:'每批最多可提交一百筆作答。'});
  const properties=PropertiesService.getScriptProperties();
  recoverAnswerWrite_(doc,properties);
  const now=Date.now(), stamp=new Date(now).toISOString(), owner=studyOwnerKey_(user);
  const months=new Map(), requests=[], accepted=[];
  let skipped=0, duplicates=0;
  for (const e of events) {
    const at=Date.parse(e?.answeredAt);
    if (!e || typeof e.eventId!=='string' || !eventIdPattern_.test(e.eventId) || !validQuestionId_(e.questionId) ||
        !Number.isFinite(at) || at<now-30*86400000 || at>now+300000 ||
        !optionIndex_(e.selectedIndex) || !optionIndex_(e.correctIndex) ||
        !Number.isInteger(e.durationMs) || e.durationMs<0 || e.durationMs>600000 ||
        !ANSWER_MODES_.includes(e.mode) || !['first','retry','review'].includes(e.attemptType) ||
        !['','sure','unsure','guess'].includes(e.confidence) || typeof e.sessionId!=='string' || !/^[\w-]{1,100}$/.test(e.sessionId) ||
        ['category','conceptKey','questionHash'].some(k=>typeof e[k]!=='string'||e[k].length>256)) { skipped++; continue; }
    const month=Utilities.formatDate(new Date(at),'Asia/Hong_Kong','yyyyMM');
    if (!months.has(month)) {
      const sheet=logTable_(doc,'AnswerLog_'+month,ANSWER_FIELDS_);
      const count=sheet.getLastRow()-1;
      months.set(month,{sheet,rows:[],seen:new Set(count?sheet.getRange(2,1,count,1).getValues().flat():[])});
    }
    const group=months.get(month);
    if (group.seen.has(e.eventId)) { duplicates++; continue; }
    group.seen.add(e.eventId);
    const row={...e,answeredAt:new Date(at).toISOString(),submittedAt:stamp,accountKey:owner,classGroup:logClass_(user),
      isCorrect:e.selectedIndex===e.correctIndex,hintUsed:e.hintUsed===true,explanationViewed:e.explanationViewed===true};
    group.rows.push(ANSWER_FIELDS_.map(k=>row[k]));
    accepted.push(row);
  }
  for (const group of months.values()) if (group.rows.length) requests.push({name:group.sheet.getName(),start:group.sheet.getLastRow()+1,rows:group.rows});
  if (accepted.length) {
    const sheet=logTable_(doc,'QuestionStats',STAT_FIELDS_);
    const rows=sheet.getDataRange().getValues().slice(1);
    const byId=new Map(rows.map((r,i)=>[String(r[0]),i]));
    const changed=new Set(), existing=rows.length;
    for (const e of accepted) {
      if (!byId.has(e.questionId)) {
        byId.set(e.questionId,rows.length);
        rows.push([e.questionId,e.category,e.conceptKey,0,0,0,0,0,0,0,0,0,0,'','']);
      }
      const idx=byId.get(e.questionId), r=rows[idx];
      r[3]++; r[4]+=Number(e.isCorrect); r[5+e.selectedIndex]++; r[9]+=e.durationMs;
      if (e.confidence) r[10+['sure','unsure','guess'].indexOf(e.confidence)]++;
      if (!r[13] || Date.parse(r[13])<Date.parse(e.answeredAt)) r[13]=e.answeredAt;
      r[14]=stamp;
      if (idx<existing) changed.add(idx);
    }
    for (const idx of changed) requests.push({name:'QuestionStats',start:idx+2,rows:[rows[idx]]});
    if (rows.length>existing) requests.push({name:'QuestionStats',start:existing+2,rows:rows.slice(existing)});
    commitAnswerWrite_(doc,properties,requests);
  }
  return jsonOut({result:'success',accepted:accepted.length,skipped,duplicates});
}
function ensureReportRewardCol_(sheet, headers) {
  const existing = headers.indexOf('rewardPaidAt');
  if (existing >= 0) return existing;
  const col = Math.max(headers.length, REPORT_FIELDS_.length - 1);
  if (typeof sheet.getMaxColumns === 'function' && col + 1 > sheet.getMaxColumns()) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), col + 1 - sheet.getMaxColumns());
  }
  sheet.getRange(1, col + 1, 1, 1).setValues([['rewardPaidAt']]);
  return col;
}
function submitQuestionReport_(doc,user,p) {
  const now=Date.now(), owner=studyOwnerKey_(user);
  if (typeof p.reportId!=='string' || !eventIdPattern_.test(p.reportId) || !validQuestionId_(p.questionId) || !REPORT_REASONS_.includes(p.reason) ||
      typeof p.comment!=='string' || p.comment.length>500 || !ANSWER_MODES_.includes(p.mode) ||
      !(p.selectedIndex==null || p.selectedIndex==='' || optionIndex_(p.selectedIndex)) ||
      typeof p.category!=='string' || p.category.length>160) return jsonOut({result:'error',error:'回報內容無效。'});
  const sheet=logTable_(doc,'QuestionReports',REPORT_FIELDS_);
  const allRows=sheet.getDataRange().getValues();
  ensureReportRewardCol_(sheet,allRows[0].map(h=>String(h || '').trim()));
  const rows=allRows.slice(1);
  let recent=0;
  for (const row of rows) {
    if (row[6]!==owner) {
      if (row[0]===p.reportId) return jsonOut({result:'error',error:'回報編號無效。'});
      continue;
    }
    const age=now-Date.parse(row[1]);
    if (row[0]===p.reportId || (String(row[2])===p.questionId && age<86400000)) {
      if (PropertiesService.getScriptProperties().getProperty('reportMailPending:'+row[0])) {
        return sendQuestionReportMail_(Object.fromEntries(REPORT_FIELDS_.map((field,i)=>[field,row[i]])));
      }
      return jsonOut({result:'success',duplicate:true,reportedAt:row[1]});
    }
    if (age<3600000) recent++;
  }
  if (recent>=10) return jsonOut({result:'error',error:'本小時的回報次數已達上限，請稍後再試。'});
  const report={...p,reportedAt:new Date(now).toISOString(),accountKey:owner,classGroup:logClass_(user),
    selectedIndex:p.selectedIndex??'',status:'open',handledAt:'',resolution:'',rewardPaidAt:''};
  writeLogRange_(sheet,sheet.getLastRow()+1,[REPORT_FIELDS_.map(k=>report[k])]);
  SpreadsheetApp.flush();
  return sendQuestionReportMail_(report);
}
function claimQuestionReportRewards_(doc,userSheet,user) {
  if (!doc || !userSheet || !user?.sub) return null;
  const sheet=doc.getSheetByName('QuestionReports');
  if (!sheet || sheet.getLastRow()<2) return null;
  const preview=sheet.getDataRange().getValues();
  const headers=preview[0].map(h=>String(h || '').trim());
  const idCol=headers.indexOf('reportId'), ownerCol=headers.indexOf('accountKey'), statusCol=headers.indexOf('status'), paidCol=headers.indexOf('rewardPaidAt');
  if (idCol<0 || ownerCol<0 || statusCol<0) return null;
  const owner=studyOwnerKey_(user);
  const isUnpaidValid_=(row,pCol)=>
    String(row[ownerCol] || '').trim()===owner &&
    String(row[statusCol] || '').trim()==='resolved_valid' &&
    String(row[idCol] || '').trim()!=='' &&
    (pCol<0 || !String(row[pCol] || '').trim());
  if (!preview.slice(1).some(row=>isUnpaidValid_(row,paidCol))) return null;

  const lock=LockService.getScriptLock();
  if (!lock.tryLock(10000)) return null;
  try {
    const data=sheet.getDataRange().getValues();
    const freshHeaders=data[0].map(h=>String(h || '').trim());
    const fId=freshHeaders.indexOf('reportId'), fOwner=freshHeaders.indexOf('accountKey'), fStatus=freshHeaders.indexOf('status');
    let pCol=freshHeaders.indexOf('rewardPaidAt');
    if (fId<0 || fOwner<0 || fStatus<0) return null;
    const matched=[];
    for (let i=1;i<data.length;i++) {
      const row=data[i];
      if (String(row[fOwner] || '').trim()===owner &&
          String(row[fStatus] || '').trim()==='resolved_valid' &&
          String(row[fId] || '').trim()!=='' &&
          (pCol<0 || !String(row[pCol] || '').trim())) {
        matched.push({rowNum:i+1,reportId:String(row[fId]).trim()});
      }
    }
    if (!matched.length) return null;

    if (userSheet.getLastRow()<1) return null;
    const headerCell=userSheet.getRange(1,PET_ROOM_COLUMN_,1,1);
    const header=headerCell.getValues()[0][0];
    if (header!==PET_ROOM_HEADER_) {
      const colRange=userSheet.getRange(1,PET_ROOM_COLUMN_,Math.max(1,userSheet.getLastRow()),1);
      const occupied=typeof colRange.isBlank==='function'
        ? !colRange.isBlank()
        : colRange.getValues().some(([v])=>v!=='' && v!=null);
      if (header || occupied) return null;
      headerCell.setValues([[PET_ROOM_HEADER_]]);
    }

    const uRows=userSheet.getRange(1,1,userSheet.getLastRow(),PET_ROOM_COLUMN_).getValues();
    const cells=uRows.map((row,i)=>{
      if (!i || !row[PET_ROOM_COLUMN_-1]) return null;
      try { return JSON.parse(row[PET_ROOM_COLUMN_-1]); } catch (_) { return null; }
    });
    const ownedRow=cells.findIndex(st=>st && st.subject===user.sub);
    let index=ownedRow;
    if (index<0) {
      const exactRows=uRows.map((row,i)=>i>0 && row[0]===user.name ? i : -1).filter(i=>i>=0);
      if (exactRows.length>1) return null;
      if (exactRows.length===1) {
        index=exactRows[0];
      } else {
        const key=canonicalKey_(user.name);
        const matches=uRows.map((row,i)=>i>0 && canonicalKey_(row[0])===key ? i : -1).filter(i=>i>=0);
        if (matches.length>1) return null;
        index=matches[0] ?? -1;
      }
    }
    if (index>=0 && cells[index] && cells[index].subject && cells[index].subject!==user.sub) return null;
    if (index<0) {
      const newRow=[user.name,0,'',0,0,0,0,0,0,''];
      userSheet.appendRow(newRow);
      uRows.push(newRow);
      cells.push(null);
      index=uRows.length-1;
    }

    const date=Utilities.formatDate(new Date(),'Asia/Hong_Kong','yyyy-MM-dd');
    const dayNumber=Math.floor(Date.parse(date+'T00:00:00Z')/86400000);
    const state=cells[index] || {
      subject:user.sub,version:0,loginDay:dayNumber,food:0,selected:0,
      day:1,bonds:[0],owned:['mochi'],fed:false,fedPets:[],interactions:[],
      surprise:null,surpriseUsed:false,
      roomOwned:typeof roomStarter!=='undefined' ? roomStarter.slice() : []
    };
    const paidIds=new Set(Array.isArray(state.reportRewardIds)?state.reportRewardIds:[]);
    const newlyPaidIds=[];
    for (const item of matched) {
      if (!paidIds.has(item.reportId)) {
        paidIds.add(item.reportId);
        newlyPaidIds.push(item.reportId);
      }
    }

    const stamp=new Date().toISOString();
    if (newlyPaidIds.length>0) {
      const coins=Math.max(0,Math.floor(Number(uRows[index][4]) || 0));
      const nextCoins=coins+newlyPaidIds.length*REPORT_REWARD_COINS_;
      state.reportRewardIds=Array.from(paidIds);
      state.version=(Number(state.version) || 0)+1;
      writePetWalletRow_(userSheet,index,nextCoins,state);
      SpreadsheetApp.flush();
    }

    pCol=ensureReportRewardCol_(sheet,freshHeaders);
    for (const item of matched) {
      sheet.getRange(item.rowNum,pCol+1,1,1).setValues([[stamp]]);
    }
    SpreadsheetApp.flush();

    return newlyPaidIds.length
      ? {count:newlyPaidIds.length,coins:newlyPaidIds.length*REPORT_REWARD_COINS_,reportIds:newlyPaidIds}
      : null;
  } finally {
    lock.releaseLock();
  }
}
function sendQuestionReportMail_(report) {
  const pending='reportMailPending:'+report.reportId;
  const properties=PropertiesService.getScriptProperties();
  properties.setProperty(pending,'1');
  try {
    MailApp.sendEmail('sohinrick@muse.ai','[題目回報] '+report.questionId+' '+report.reason,
      ['questionId','category','reason','comment','classGroup','mode','selectedIndex','reportedAt','reportId'].map(k=>k+': '+report[k]).join('\n'));
  } catch (err) {
    console.error('QuestionReports notification failed: '+report.reportId+' '+String(err));
    return jsonOut({result:'error',error:'回報已儲存，但通知電郵未能寄出。請稍後再試。'});
  }
  properties.deleteProperty(pending);
  return jsonOut({result:'success',reportedAt:report.reportedAt});
}
