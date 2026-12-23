import { usePWAContext } from '../contexts/PWAContext';

export function usePWAInstall() {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isAndroid,
    isInApp,
    isIosSafariBrowser,
    defaultPlatform,
    canShowBanner,
    install,
    installOrGuide,
    openInstallGuide,
    openIOSGuide,
    dismissBanner,
  } = usePWAContext();

  return {
    isInstallable,
    isInstalled,
    isIOS,
    isAndroid,
    isInApp,
    isIosSafariBrowser,
    defaultPlatform,
    canShowBanner,
    install,
    installOrGuide,
    openInstallGuide,
    openIOSGuide,
    dismissBanner,
  };
}
