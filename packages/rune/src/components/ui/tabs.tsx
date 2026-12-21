import * as TabsPrimitive from '@radix-ui/react-tabs';
import * as React from 'react';

import { cn } from '../../lib/utils';

export type TabsSize = 'default' | 'small';

const TabsSizeContext = React.createContext<TabsSize>('default');

type TabsProps = React.ComponentPropsWithoutRef<typeof TabsPrimitive.Root> & {
  size?: TabsSize;
};

export const Tabs = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Root>,
  TabsProps
>(({ size = 'default', ...props }, ref) => (
  <TabsSizeContext.Provider value={size}>
    <TabsPrimitive.Root ref={ref} {...props} />
  </TabsSizeContext.Provider>
));
Tabs.displayName = TabsPrimitive.Root.displayName;

type TabsListProps = React.ComponentPropsWithoutRef<typeof TabsPrimitive.List> & {
  size?: TabsSize;
};

export const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  TabsListProps
>(({ className, size, children, ...props }, ref) => {
  const contextSize = React.useContext(TabsSizeContext);
  const resolvedSize = size ?? contextSize;
  const listRef = React.useRef<React.ElementRef<typeof TabsPrimitive.List>>(null);
  const [pill, setPill] = React.useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);

  React.useImperativeHandle(ref, () => listRef.current!);

  const measure = React.useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    const active = list.querySelector<HTMLElement>(
      '[role="tab"][data-state="active"]',
    );
    if (!active) {
      setPill(null);
      return;
    }
    const listRect = list.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    setPill({
      left: activeRect.left - listRect.left + list.scrollLeft,
      top: activeRect.top - listRect.top + list.scrollTop,
      width: activeRect.width,
      height: activeRect.height,
    });
  }, []);

  React.useLayoutEffect(() => {
    measure();
    const list = listRef.current;
    if (!list) return;

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(measure)
        : null;
    resizeObserver?.observe(list);

    const mutationObserver = new MutationObserver(measure);
    mutationObserver.observe(list, {
      attributes: true,
      attributeFilter: ['data-state'],
      childList: true,
      characterData: true,
      subtree: true,
    });

    window.addEventListener('resize', measure);
    void document.fonts?.ready.then(measure).catch(() => undefined);

    return () => {
      resizeObserver?.disconnect();
      mutationObserver.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [measure, resolvedSize]);

  return (
    <TabsPrimitive.List
      ref={listRef}
      className={cn(
        'relative inline-flex w-full items-center justify-center rounded-xl bg-[var(--color-muted)] p-1 text-[var(--color-muted-foreground)]',
        resolvedSize === 'small' ? 'h-9 rounded-lg' : 'h-11',
        className,
      )}
      {...props}
    >
      {pill ? (
        <span
          aria-hidden
          className={cn(
            'pointer-events-none absolute top-0 left-0 z-0 bg-white shadow-sm transition-[transform,width,height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
            resolvedSize === 'small' ? 'rounded-md' : 'rounded-lg',
          )}
          style={{
            width: pill.width,
            height: pill.height,
            transform: `translate(${pill.left}px, ${pill.top}px)`,
          }}
        />
      ) : null}
      {children}
    </TabsPrimitive.List>
  );
});
TabsList.displayName = TabsPrimitive.List.displayName;

type TabsTriggerProps = React.ComponentPropsWithoutRef<
  typeof TabsPrimitive.Trigger
> & {
  size?: TabsSize;
};

export const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  TabsTriggerProps
>(({ className, size, ...props }, ref) => {
  const contextSize = React.useContext(TabsSizeContext);
  const resolvedSize = size ?? contextSize;
  return (
    <TabsPrimitive.Trigger
      ref={ref}
      className={cn(
        'relative z-[1] inline-flex flex-1 items-center justify-center whitespace-nowrap font-semibold transition-colors duration-200 data-[state=active]:text-slate-900 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50',
        resolvedSize === 'small'
          ? 'rounded-md px-2.5 py-1.5 text-xs'
          : 'rounded-lg px-3 py-2 text-sm',
        className,
      )}
      {...props}
    />
  );
});
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

export const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      'mt-3 focus-visible:outline-none data-[state=active]:animate-in data-[state=active]:fade-in-0 data-[state=active]:zoom-in-95 duration-200',
      className,
    )}
    {...props}
  />
));
TabsContent.displayName = TabsPrimitive.Content.displayName;
