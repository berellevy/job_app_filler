import {
  MutableRefObject,
  Dispatch,
  SetStateAction,
  MouseEvent,
  useRef,
  useState,
  useEffect,
} from 'react';
import { AppContextType } from '../AppContext';

export type PopperState = {
  anchorRef: MutableRefObject<HTMLDivElement | null>;
  popperRef: MutableRefObject<HTMLDivElement | null>;
  anchorEl: HTMLElement | null;
  setAnchorEl: Dispatch<SetStateAction<HTMLElement | null>>;
  isOpen: boolean;
  close: () => void;
  open: () => void;
  handleToggleButtonClick: (e: MouseEvent<HTMLElement>) => void;
  handleRefreshButtonClick: () => Promise<void>;
  isRefreshing: boolean;
  fieldType: string;
};

function isInRect(
  x: number,
  y: number,
  rects: Array<DOMRect | undefined>,
  margin: number = 0,
): boolean {
  return rects.some((rect) => {
    return (
      Boolean(rect) &&
      x >= rect!.left - margin &&
      x <= rect!.right + margin &&
      y >= rect!.top - margin &&
      y <= rect!.bottom + margin
    );
  });
}

export const usePopperState = ({
  init,
  backend,
}: Pick<AppContextType, 'init' | 'backend'>): PopperState => {
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const popperRef = useRef<HTMLDivElement | null>(null);
  const isOpen = Boolean(anchorEl);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const handleRefreshButtonClick = async () => {
    setIsRefreshing(true);
    await init();
    setIsRefreshing(false);
  };

  const close = () => {
    setAnchorEl(null);
  };

  const open = () => {
    setAnchorEl(anchorRef.current);
  };

  const handleEscape = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  };

  const handleClickAway = (e: PointerEvent) => {
    const { x, y } = e;
    const rects = [popperRef.current?.getBoundingClientRect()];
    const path = e.composedPath();
    const isInModal = () =>
      path.some((el) => {
        return (
          el instanceof HTMLElement && el.classList?.contains('MuiModal-root')
        );
      });
    const clickedWidget = path.some(
      (el) =>
        el instanceof HTMLElement &&
        (el.hasAttribute('data-jaf-host') ||
          el.classList.contains('jaf-widget')),
    );
    const isInside =
      isInRect(x, y, rects) ||
      backend.clickIsInFormfield(e) ||
      isInModal() ||
      clickedWidget;
    if (!isInside) {
      close();
    }
  };

  useEffect(() => {
    if (isOpen) {
      document.addEventListener('keyup', handleEscape);
      document.addEventListener('click', handleClickAway);
    }
    return () => {
      document.removeEventListener('keyup', handleEscape);
      document.removeEventListener('click', handleClickAway);
    };
  }, [isOpen]);

  const handleToggleButtonClick = (e: MouseEvent<HTMLElement>) => {
    if (!isOpen) {
      open();
    } else if (e.currentTarget.contains(e.target as Node)) {
      close();
    }
  };

  return {
    anchorEl,
    popperRef,
    setAnchorEl,
    anchorRef,
    isOpen,
    open,
    close,
    handleToggleButtonClick,
    handleRefreshButtonClick,
    isRefreshing,
    fieldType: backend.fieldType,
  };
};
