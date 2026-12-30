// `?doc=` is the printable document view; everything else is the app. Each is loaded with a dynamic
// import, so the document page never loads three.js / react-three-fiber.
const root = document.getElementById('root')!;
const params = new URLSearchParams(location.search);
if (params.has('doc')) {
  void import('./doc/DocView').then((m) => m.mountDoc(root));
} else if (params.has('analysis')) {
  void import('./trace/print/AnalysisPrint').then((m) => m.mountAnalysis(root));
} else {
  void import('./mountApp').then((m) => m.mountApp(root));
}
