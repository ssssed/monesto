import { Outlet, useRouterState } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';

import { GlassTabBar } from './glass-tab-bar';
import { ROUTES } from '@/shared/config/routes';
import { getAppDesignMode } from '@/kernel/features';
import { WinterSnow } from '@/shared/ui/winter-snow';

export function RootLayout() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const onboarding = pathname.startsWith(ROUTES.onboarding.index);
  const winter = getAppDesignMode() === 'winter';
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname]);

  return (
    <div
      className={`app-shell relative${winter ? ' app-shell--winter' : ''}`}
    >
      <WinterSnow />
      <div ref={scrollRef} className="app-scroll relative z-[1]">
        <Outlet />
      </div>
      {!onboarding ? <GlassTabBar /> : null}
    </div>
  );
}
