/**
 * invisible app to show popups on the whole page.
 */
import { Box, Divider } from '@mui/material';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import React, { useState, useRef, useEffect, FC } from 'react';
import { v4 as uuid4 } from 'uuid';
import { releases, ReleaseComponent } from './Releases';
import { LogoTitleBar } from '@src/shared/components/LogoTitleBar';
import { joinComponents } from '@src/shared/utils/react';
import {
  JAF_CONTENT_ROOT_ID,
  mountReactAppInShadow,
} from '@src/shared/ui/shadowMount';

export const EVENT_LISTENER_ID: string = uuid4();

const ContentApp: FC = () => {
  const [open, setOpen] = useState(false);
  const descriptionElementRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const onShow = () => setOpen(true);
    document.addEventListener(EVENT_LISTENER_ID, onShow);
    return () => document.removeEventListener(EVENT_LISTENER_ID, onShow);
  }, []);

  useEffect(() => {
    if (open) {
      descriptionElementRef.current?.focus();
    }
  }, [open]);

  const handleClose = () => {
    setOpen(false);
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      scroll={'paper'}
      aria-labelledby="scroll-dialog-title"
      aria-describedby="scroll-dialog-description"
    >
      <DialogTitle id="scroll-dialog-title" sx={{ p: 1 }}>
        <LogoTitleBar>What&apos;s New</LogoTitleBar>
      </DialogTitle>
      <DialogContent>
        <DialogContentText
          id="scroll-dialog-description"
          ref={descriptionElementRef}
          tabIndex={-1}
          component={Box}
        >
          {joinComponents(
            releases.map((release, index) => {
              return <ReleaseComponent key={index} release={release} />;
            }),
            <Divider sx={{ my: 1 }} />,
          )}
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={handleClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
};

export const loadApp = () => {
  if (document.getElementById(JAF_CONTENT_ROOT_ID)) {
    return;
  }
  mountReactAppInShadow(
    <ContentApp />,
    (host) => {
      document.body.appendChild(host);
    },
    { id: JAF_CONTENT_ROOT_ID, overlay: true },
  );
};
