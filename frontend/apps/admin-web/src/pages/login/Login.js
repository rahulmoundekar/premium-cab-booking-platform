import React, { useState } from 'react';
import {
  Alert,
  Button,
  CircularProgress,
  Grid,
  TextField,
  Typography,
} from '@mui/material';
import { useNavigate } from 'react-router-dom';

import useStyles from './styles';
import logo from './logo.svg';
import { loginUser, useUserDispatch } from '../../context/UserContext';

function Login() {
  const classes = useStyles();
  const navigate = useNavigate();
  const dispatch = useUserDispatch();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setError('');
    setLoading(true);
    const result = await loginUser(dispatch, email, password);
    setLoading(false);

    if (result.success) {
      navigate('/app/dashboard', { replace: true });
    } else {
      setError(result.message);
    }
  }

  return (
    <Grid container className={classes.container}>
      <div className={classes.logotypeContainer}>
        <img src={logo} alt="Suabhi Cab" className={classes.logotypeImage} />
        <Typography className={classes.logotypeText}>
          SUABHI CAB
        </Typography>
      </div>
      <div className={classes.formContainer}>
        <form className={classes.form} onSubmit={submit}>
          <Typography variant="overline" color="primary">
            OPERATIONS WORKSPACE
          </Typography>
          <Typography variant="h4" className={classes.greeting}>
            Sign in
          </Typography>
          <Typography color="text.secondary" align="center" sx={{ mb: 2 }}>
            Use your authorized Suabhi operations account.
          </Typography>

          {error ? <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert> : null}

          <TextField
            id="admin-email"
            label="Email address"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="username"
            margin="normal"
            fullWidth
            required
            autoFocus
          />
          <TextField
            id="admin-password"
            label="Password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            margin="normal"
            fullWidth
            required
          />
          <div className={classes.formButtons}>
            <Button
              type="submit"
              variant="contained"
              color="primary"
              size="large"
              fullWidth
              disabled={loading || !email.trim() || !password}
            >
              {loading ? <CircularProgress size={23} color="inherit" /> : 'Sign in securely'}
            </Button>
          </div>
          <Typography variant="caption" color="text.secondary" align="center" display="block" sx={{ mt: 3 }}>
            Access is restricted to ADMIN, SUPER_ADMIN, FLEET_MANAGER and DISPATCHER roles.
          </Typography>
        </form>
      </div>
    </Grid>
  );
}

export default Login;
