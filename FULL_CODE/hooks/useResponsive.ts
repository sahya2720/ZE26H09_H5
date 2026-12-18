import { useWindowDimensions } from 'react-native';

export function useResponsive() {
  const { width, height } = useWindowDimensions();
  const isSmallPhone = width < 380;
  const isPhone = width < 720;
  const isTablet = width >= 720 && width < 1024;
  const isDesktop = width >= 1024;
  const isLandscape = width > height;

  return {
    width,
    height,
    isSmallPhone,
    isPhone,
    isTablet,
    isDesktop,
    isLandscape,
    horizontalPadding: isSmallPhone ? 12 : isPhone ? 16 : 24,
    contentMaxWidth: isDesktop ? 1040 : isTablet ? 860 : 760,
  };
}
