// Hands a text file to the browser's download. Under `npm start` that is a plain download; in the app,
// electron/main.js catches it in will-download and shows the system save dialog.
export function downloadText({ filename, text }) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
