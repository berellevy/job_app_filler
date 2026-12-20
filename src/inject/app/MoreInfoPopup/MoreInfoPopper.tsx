import { Box, Fade, Paper, Popper } from '@mui/material';
import React, { FC } from 'react';
import { useAppContext } from '../AppContext';
import MoreInfoCardContainer from './MoreInfoCardContainer';

export const MoreInfoPopper: FC = () => {
  const {
    moreInfoPopper: { isOpen, popperRef, anchorEl },
  } = useAppContext();

  return (
    <Popper
      id={isOpen ? `more-info-popper` : undefined}
      ref={popperRef as React.Ref<HTMLDivElement>}
      open={isOpen}
      anchorEl={anchorEl}
      placement="right-end"
      transition
      sx={{ zIndex: 2147483646 }}
    >
      {({ TransitionProps }) => (
        <Fade {...TransitionProps} timeout={350}>
          <Box mx={1}>
            <Paper
              elevation={8}
              sx={{ backgroundColor: '#fff', minWidth: 280 }}
            >
              <Box mt={2}>
                <MoreInfoCardContainer />
              </Box>
            </Paper>
          </Box>
        </Fade>
      )}
    </Popper>
  );
};
