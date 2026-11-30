import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppBar, Toolbar, IconButton, Menu, MenuItem } from '@mui/material';
import { useTheme } from '@mui/material';
import {
  Menu as MenuIcon,
  Person as AccountIcon,
  ArrowBack as ArrowBackIcon,
} from '@mui/icons-material';
import classNames from 'classnames';

import profile from '../../images/main-profile.png';
import useStyles from './styles';
import { Typography, Avatar } from '../Wrappers/Wrappers';
import {
  useLayoutState,
  useLayoutDispatch,
  toggleSidebar,
} from '../../context/LayoutContext';
import {
  useUserDispatch,
  useUserState,
  signOut,
} from '../../context/UserContext';

export default function Header() {
  const classes = useStyles();
  const theme = useTheme();
  const navigate = useNavigate();
  const layoutState = useLayoutState();
  const layoutDispatch = useLayoutDispatch();
  const userDispatch = useUserDispatch();
  const { currentUser } = useUserState();

  const [profileMenu, setProfileMenu] = useState(null);
  const [isSmall, setSmall] = useState(false);
  const firstName = currentUser?.fullName?.trim().split(/\\s+/)[0]
    || currentUser?.email?.split('@')[0]
    || 'Operations';

  useEffect(() => {
    function handleWindowWidthChange() {
      setSmall(window.innerWidth < theme.breakpoints.values.md);
    }
    window.addEventListener('resize', handleWindowWidthChange);
    handleWindowWidthChange();
    return () => window.removeEventListener('resize', handleWindowWidthChange);
  }, [theme.breakpoints.values.md]);

  function handleSignOut() {
    setProfileMenu(null);
    void signOut(userDispatch, navigate);
  }

  return (
    <AppBar position="fixed" className={classes.appBar}>
      <Toolbar className={classes.toolbar}>
        <IconButton
          color="inherit"
          aria-label="Toggle navigation"
          onClick={() => toggleSidebar(layoutDispatch)}
          className={classNames(
            classes.headerMenuButton,
            classes.headerMenuButtonCollapse,
          )}
        >
          {(!layoutState.isSidebarOpened && isSmall)
            || (layoutState.isSidebarOpened && !isSmall) ? (
              <ArrowBackIcon className={classes.headerIconCollapse} />
            ) : (
              <MenuIcon className={classes.headerIconCollapse} />
            )}
        </IconButton>

        <Typography variant="h6" weight="medium" className={classes.logotype}>
          SUABHI CAB OPERATIONS
        </Typography>
        <div className={classes.grow} />

        <IconButton
          aria-label="Open account menu"
          aria-haspopup="true"
          color="inherit"
          className={classes.headerMenuButton}
          aria-controls="profile-menu"
          onClick={(event) => setProfileMenu(event.currentTarget)}
        >
          <Avatar
            alt={firstName}
            src={profile}
            classes={{ root: classes.headerIcon }}
          >
            {firstName[0]?.toUpperCase()}
          </Avatar>
        </IconButton>

        <Typography
          block
          style={{ display: 'flex', alignItems: 'center', marginLeft: 8 }}
        >
          <span className={classes.profileLabel}>Hi,&nbsp;</span>
          <Typography weight="bold" className={classes.profileLabel}>
            {firstName}
          </Typography>
        </Typography>

        <Menu
          id="profile-menu"
          open={Boolean(profileMenu)}
          anchorEl={profileMenu}
          onClose={() => setProfileMenu(null)}
          className={classes.headerMenu}
          classes={{ paper: classes.profileMenu }}
          disableAutoFocusItem
        >
          <div className={classes.profileMenuUser}>
            <Typography variant="h4" weight="medium">{currentUser?.fullName || firstName}</Typography>
            <Typography className={classes.profileMenuLink} color="primary">
              {currentUser?.email}
            </Typography>
          </div>
          <MenuItem
            className={classNames(classes.profileMenuItem, classes.headerMenuItem)}
            onClick={handleSignOut}
          >
            <AccountIcon className={classes.profileMenuIcon} />
            Sign out
          </MenuItem>
          <div className={classes.profileMenuUser}>
            <Link
              to="/app/dashboard"
              className={classes.profileMenuLink}
              onClick={() => setProfileMenu(null)}
            >
              Operations console
            </Link>
          </div>
        </Menu>
      </Toolbar>
    </AppBar>
  );
}
