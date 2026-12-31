import React, { useCallback, useEffect, useState } from 'react';
import type { ComponentProps, ComponentType, CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, useLocation } from 'react-router';
import { animated, config, useSpring } from 'react-spring';

import { useResponsive } from '@actual-app/components/hooks/useResponsive';
import {
  SvgAdd,
  SvgCog,
  SvgHome,
  SvgPiggyBank,
  SvgReports,
  SvgStoreFront,
  SvgTag,
  SvgTuning,
  SvgViewList,
  SvgWallet,
} from '@actual-app/components/icons/v1';
import { SvgCalendar3 } from '@actual-app/components/icons/v2';
import { styles } from '@actual-app/components/styles';
import { theme } from '@actual-app/components/theme';
import { View } from '@actual-app/components/view';
import { useDrag } from '@use-gesture/react';

import { useFeatureFlag } from '#hooks/useFeatureFlag';
import { useIsTestEnv } from '#hooks/useIsTestEnv';
import { useScrollListener } from '#hooks/useScrollListener';
import { setNotificationInset } from '#notifications/notificationsSlice';
import { useDispatch } from '#redux';

const COLUMN_COUNT = 3;
const TAB_BAR_COLUMN_COUNT = 5;
const ROW_COUNT = 2;
const PILL_HEIGHT = 15;
const ROW_HEIGHT = 70;
const TOTAL_HEIGHT = ROW_HEIGHT * ROW_COUNT;
const OPEN_FULL_Y = 1;
const OPEN_DEFAULT_Y = TOTAL_HEIGHT - ROW_HEIGHT;
const HIDDEN_Y = TOTAL_HEIGHT;
const NOTIFICATION_GAP = 15;

export const MOBILE_NAV_HEIGHT = ROW_HEIGHT + PILL_HEIGHT;

export function MobileNavTabs() {
  const { t } = useTranslation();
  const { isNarrowWidth } = useResponsive();
  const isTestEnv = useIsTestEnv();
  const dispatch = useDispatch();
  const isTabBarEnabled = useFeatureFlag('mobileTabBar');
  const isQuickAddEnabled = useFeatureFlag('quickAddTransaction');
  const isInsightsEnabled = useFeatureFlag('insightsDashboard');
  const isStoresEnabled = useFeatureFlag('storeBreakdown');
  const columnCount = isTabBarEnabled ? TAB_BAR_COLUMN_COUNT : COLUMN_COUNT;
  const [navbarState, setNavbarState] = useState<'default' | 'open' | 'hidden'>(
    'default',
  );

  const navTabStyle = {
    flex: `1 1 ${100 / columnCount}%`,
    height: ROW_HEIGHT,
    padding: isTabBarEnabled ? '10px 2px' : 10,
    maxWidth: `${100 / columnCount}%`,
  };

  const [{ y }, api] = useSpring(() => ({ from: { y: OPEN_DEFAULT_Y } }), []);

  const openFull = useCallback(
    ({ canceled }: { canceled?: boolean }) => {
      // when cancel is true, it means that the user passed the upwards threshold
      // so we change the spring config to create a nice wobbly effect
      setNavbarState('open');
      void api.start({
        to: { y: OPEN_FULL_Y },
        immediate: isTestEnv,
        config: canceled ? config.wobbly : config.stiff,
      });
    },
    [api, isTestEnv],
  );

  const openDefault = useCallback(
    (velocity = 0) => {
      setNavbarState('default');
      void api.start({
        to: { y: OPEN_DEFAULT_Y },
        immediate: isTestEnv,
        config: { ...config.stiff, velocity },
      });
    },
    [api, isTestEnv],
  );

  const hide = useCallback(
    (velocity = 0) => {
      setNavbarState('hidden');
      void api.start({
        to: { y: HIDDEN_Y },
        immediate: isTestEnv,
        config: { ...config.stiff, velocity },
      });
    },
    [api, isTestEnv],
  );

  // The same route element serves every settings page (/settings/*), so the
  // navbar isn't remounted when navigating between them. Reset it on every
  // route change so a navbar hidden by scrolling doesn't stay hidden.
  const { pathname } = useLocation();
  useEffect(() => {
    openDefault();
  }, [pathname, openDefault]);

  useEffect(() => {
    if (!isNarrowWidth) {
      return;
    }

    const navHeight =
      navbarState === 'open'
        ? TOTAL_HEIGHT + PILL_HEIGHT
        : navbarState === 'hidden'
          ? PILL_HEIGHT
          : MOBILE_NAV_HEIGHT;

    dispatch(
      setNotificationInset({
        inset: { bottom: navHeight + NOTIFICATION_GAP },
      }),
    );

    return () => {
      dispatch(setNotificationInset(null));
    };
  }, [dispatch, isNarrowWidth, navbarState]);

  // Home, Spending, quick add, Stores and Budget on the first row. The
  // remaining pages are on the second row, reached by dragging the bar up.
  const tabBarTabs = [
    {
      name: t('Home'),
      path: isInsightsEnabled ? '/insights' : '/reports',
      style: navTabStyle,
      Icon: SvgHome,
    },
    {
      name: t('Spending'),
      path: '/accounts/all',
      style: navTabStyle,
      Icon: SvgViewList,
    },
    {
      name: t('Add'),
      path: isQuickAddEnabled ? '/transactions/quick-add' : '/transactions/new',
      style: navTabStyle,
      Icon: SvgAdd,
    },
    {
      name: t('Stores'),
      path: isStoresEnabled ? '/stores' : '/payees',
      style: navTabStyle,
      Icon: SvgStoreFront,
    },
    {
      name: t('Budget'),
      path: '/budget',
      style: navTabStyle,
      Icon: SvgWallet,
    },
    {
      name: t('Accounts'),
      path: '/accounts',
      end: true,
      style: navTabStyle,
      Icon: SvgPiggyBank,
    },
    {
      name: t('Schedules'),
      path: '/schedules',
      style: navTabStyle,
      Icon: SvgCalendar3,
    },
    {
      name: t('Rules'),
      path: '/rules',
      style: navTabStyle,
      Icon: SvgTuning,
    },
    {
      name: t('Tags'),
      path: '/tags',
      style: navTabStyle,
      Icon: SvgTag,
    },
    {
      name: t('Settings'),
      path: '/settings',
      style: navTabStyle,
      Icon: SvgCog,
    },
  ];

  const defaultTabs = [
    {
      name: t('Budget'),
      path: '/budget',
      style: navTabStyle,
      Icon: SvgWallet,
    },
    {
      name: t('Transaction'),
      path: '/transactions/new',
      style: navTabStyle,
      Icon: SvgAdd,
    },
    {
      name: t('Accounts'),
      path: '/accounts',
      style: navTabStyle,
      Icon: SvgPiggyBank,
    },
    // With the insights dashboard on, it takes this slot; the dashboard
    // links on to the reports
    isInsightsEnabled
      ? {
          name: t('Insights'),
          path: '/insights',
          style: navTabStyle,
          Icon: SvgReports,
        }
      : {
          name: t('Reports'),
          path: '/reports',
          style: navTabStyle,
          Icon: SvgReports,
        },
    {
      name: t('Schedules'),
      path: '/schedules',
      style: navTabStyle,
      Icon: SvgCalendar3,
    },
    {
      name: t('Settings'),
      path: '/settings',
      style: navTabStyle,
      Icon: SvgCog,
    },
  ];

  const navTabs = (isTabBarEnabled ? tabBarTabs : defaultTabs).map(tab => (
    <NavTab key={tab.path} onClick={() => openDefault()} {...tab} />
  ));

  useScrollListener(
    useCallback(
      ({ isScrolling, hasScrolledToEnd }) => {
        if (isScrolling('down') && !hasScrolledToEnd('up')) {
          hide();
        } else if (isScrolling('up') && !hasScrolledToEnd('down')) {
          openDefault();
        }
      },
      [hide, openDefault],
    ),
  );

  const bind = useDrag(
    ({
      last,
      velocity: [, vy],
      direction: [, dy],
      offset: [, oy],
      cancel,
      canceled,
    }) => {
      // if the user drags up passed a threshold, then we cancel
      // the drag so that the sheet resets to its open position
      if (oy < 0) {
        cancel();
      }

      // when the user releases the sheet, we check whether it passed
      // the threshold for it to close, or if we reset it to its open position
      if (last) {
        if (oy > ROW_HEIGHT * 0.5 || (vy > 0.5 && dy > 0)) {
          openDefault(vy);
        } else {
          openFull({ canceled });
        }
      } else {
        // when the user keeps dragging, we just move the sheet according to
        // the cursor position
        void api.start({ to: { y: oy }, immediate: true });
      }
    },
    {
      from: () => [0, y.get()],
      filterTaps: true,
      bounds: { top: -TOTAL_HEIGHT, bottom: TOTAL_HEIGHT - ROW_HEIGHT },
      axis: 'y',
      rubberband: true,
    },
  );

  return (
    <animated.div
      role="navigation"
      {...bind()}
      style={{
        y,
        touchAction: 'pan-x',
        backgroundColor: theme.mobileNavBackground,
        borderTop: `1px solid ${theme.menuBorder}`,
        ...styles.shadow,
        height: TOTAL_HEIGHT + PILL_HEIGHT,
        width: '100%',
        position: 'fixed',
        zIndex: 100,
        bottom: 0,
        ...(!isNarrowWidth && { display: 'none' }),
      }}
      data-navbar-state={navbarState}
    >
      <View>
        <div
          style={{
            backgroundColor: theme.pillBorder,
            borderRadius: 10,
            width: 30,
            marginTop: 5,
            marginBottom: 5,
            padding: 2,
            alignSelf: 'center',
          }}
        />
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            height: TOTAL_HEIGHT,
            width: '100%',
          }}
        >
          {navTabs}
        </View>
      </View>
    </animated.div>
  );
}

type NavTabIconProps = {
  width: number;
  height: number;
  style?: CSSProperties;
};

type NavTabProps = {
  name: string;
  path: string;
  // Only match the exact path, for a tab whose path is a prefix of another
  end?: boolean;
  Icon: ComponentType<NavTabIconProps>;
  style?: CSSProperties;
  onClick: ComponentProps<typeof NavLink>['onClick'];
};

function NavTab({
  Icon: TabIcon,
  name,
  path,
  end,
  style,
  onClick,
}: NavTabProps) {
  return (
    <NavLink
      to={path}
      end={end}
      style={({ isActive }) => ({
        ...styles.noTapHighlight,
        alignItems: 'center',
        color: isActive ? theme.mobileNavItemSelected : theme.mobileNavItem,
        display: 'flex',
        flexDirection: 'column',
        textDecoration: 'none',
        textAlign: 'center',
        textWrap: 'balance',
        userSelect: 'none',
        ...style,
      })}
      onClick={onClick}
    >
      <TabIcon width={22} height={22} style={{ minHeight: '22px' }} />
      {name}
    </NavLink>
  );
}

/**
 * The navigation bar for pages that only show it as part of the simplified
 * mobile tab bar.
 */
export function MobileTabBarNavTabs() {
  const isTabBarEnabled = useFeatureFlag('mobileTabBar');
  return isTabBarEnabled ? <MobileNavTabs /> : null;
}
