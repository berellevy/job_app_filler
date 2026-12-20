export const dispatchFileDragEvent = (
  type: string,
  element: HTMLElement,
  files: File[],
) => {
  const dataTransfer: {
    constructor: typeof DataTransfer;
    effectAllowed: string;
    dropEffect: string;
    types: string[];
    files: File[];
    items: unknown;
    setData: () => void;
    getData: () => void;
    clearData: () => void;
    setDragImage: () => void;
  } = {
    constructor: DataTransfer,
    effectAllowed: 'all',
    dropEffect: 'none',
    types: ['Files'],
    files,
    items: null,
    setData: function () {},
    getData: function () {},
    clearData: function () {},
    setDragImage: function () {},
  };
  if (window.DataTransferItemList) {
    dataTransfer.items = Object.setPrototypeOf(
      Array.prototype.map.call(files, function (file) {
        return {
          constructor: DataTransferItem,
          kind: 'file',
          type: file.type,
          getAsFile: function () {
            return file;
          },
          getAsString: function (
            callback: (result: string | ArrayBuffer | null) => void,
          ) {
            const reader = new FileReader();
            reader.onload = function (event) {
              callback(event.target?.result ?? null);
            };
            reader.readAsText(file);
          },
        };
      }),
      {
        constructor: DataTransferItemList,
        add: function () {},
        clear: function () {},
        remove: function () {},
      },
    );
  }
  const { x, y } = element.getBoundingClientRect();
  const dragEvent = new DragEvent(type, {
    bubbles: true,
    cancelable: true,
    view: document.defaultView,
    detail: 0,
    screenX: 0,
    screenY: 0,
    clientX: x,
    clientY: y,
    button: 0,
    relatedTarget: null,
  });
  Object.setPrototypeOf(dragEvent, null);
  Object.defineProperty(dragEvent, 'dataTransfer', {
    value: dataTransfer,
  });
  Object.setPrototypeOf(dragEvent, DragEvent.prototype);
  element.dispatchEvent(dragEvent);
};
