# Lesson Reflection

This reusable end-of-lesson form stores student replies in the private
“HinHin Study With You - Lesson Replies” spreadsheet. The spreadsheet is owned
by the personal Google account used to create the Apps Script project.

## Current backend

- Apps Script project: Lesson Reflection Replies Backend
- Deployment: executes as the owner; accepts users signed in with a Google account
- Storage: private spreadsheet, tab “Replies”
- API URL: configured in index.html

The web app only appends validated replies. It does not provide a public route
for reading student responses. Teachers can read them from the private sheet.

## Stored columns

Submission time, lesson date, subject, lesson title, Google login display name,
learning reflection, confidence rating, remaining question, and next step.

Student-entered text is length-limited and written as plain text so it cannot
be interpreted as a spreadsheet formula.

To update the Apps Script backend, copy Code.gs into the project editor, save,
then update the existing web app deployment to a new version.
