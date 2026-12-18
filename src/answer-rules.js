const feedbackStatus = 'reviewed';
function selectedFeedback(row,index) {
  return row?.feedback_status===feedbackStatus && Number.isInteger(index) ? row['feedback_'+index] : '';
}
