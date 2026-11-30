const hostApi = import.meta.env.VITE_API_BASE_URL || 'http://localhost:58080/api/v1';

const appConfig = {
  hostApi,
  baseURLApi: hostApi,
  isBackend: true,
  isDemoMode: false,
  app: {
    colors: {
      dark: '#002B49',
      light: '#FFFFFF',
      sea: '#004472',
      sky: '#E9EBEF',
      wave: '#D1E7F6',
      rain: '#CCDDE9',
      middle: '#D7DFE6',
      black: '#13191D',
      salat: '#21AE8C',
    },
  },
};

export default appConfig;
