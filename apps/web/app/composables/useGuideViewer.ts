export interface GuidePicture { src: string; alt: string; tall: boolean }

/** The picture open at full size in the user guide. `GuideShot` sets it and `GuideViewer` shows it. */
export const useGuideViewer = () => {
  const picture = useState<GuidePicture | null>("guide-picture", () => null);
  const open = useState("guide-viewer-open", () => false);
  const show = (next: GuidePicture) => {
    picture.value = next;
    open.value = true;
  };
  return { picture, open, show };
};
