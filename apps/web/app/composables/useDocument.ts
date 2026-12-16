/** Shows a PDF from the API in the viewer that sits in the layout. `path` is what follows /api/proxy/. */
export const useDocument = () => {
  const shown = useState<{ path: string; title: string } | null>("document-shown", () => null);
  return { shown, view: (path: string, title: string) => { shown.value = { path, title }; } };
};
