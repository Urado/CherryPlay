export const getLibraryVisibleTagCount = (panelWidth: number): number => {
  if (panelWidth < 300) {
    return 1;
  }
  if (panelWidth >= 640) {
    return 5;
  }
  if (panelWidth >= 520) {
    return 4;
  }
  if (panelWidth >= 440) {
    return 3;
  }
  return 2;
};
