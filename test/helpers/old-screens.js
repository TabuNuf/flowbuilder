// A flow file's screens as saved before flex layout: flat elements with x, y, w, h and a groupId on pattern pieces.
export const OLD_FORM_FILE = {
  seq: 8,
  screens: {
    s1: {
      size: { w: 1280, h: 720 },
      elements: [
        { id: 'e1', type: 'button', label: 'Go', x: 40, y: 300, w: 200, h: 48, actionId: 'a1' },
        { id: 'e4', type: 'label', label: 'B', x: 200, y: 120, w: 60, h: 20, groupId: 'g7' },
        { id: 'e3', type: 'heading', label: 'Title', x: 40, y: 40, w: 320, h: 44 },
        { id: 'e5', type: 'panel', label: 'A', x: 100, y: 120, w: 100, h: 50, groupId: 'g7' },
        { id: 'e6', type: 'button', label: 'C', x: 40, y: 200, w: 80, h: 30, groupId: 'g7' },
      ],
    },
    s2: { size: { w: 390, h: 844 }, elements: [] },
  },
};
