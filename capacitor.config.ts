import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.flowt.studio',
  appName: 'Flowt',
  webDir: 'dist',
  plugins: {LocalNotifications: {smallIcon: 'ic_flowt_notification'}}
};

export default config;
