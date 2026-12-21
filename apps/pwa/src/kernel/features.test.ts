import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  getAppDesignMode,
  hasFilledVacationPeriods,
  isBackupBannerEnabled,
  isWinterDesignEnabled,
  shouldShowVacationBanner,
} from './features';

const filledVacation = {
  start_date: '2026-07-16',
  end_date: '2026-07-31',
};

describe('hasFilledVacationPeriods', () => {
  it('false для пустого списка', () => {
    expect(hasFilledVacationPeriods([])).toBe(false);
  });

  it('true если есть период с датами', () => {
    expect(hasFilledVacationPeriods([filledVacation])).toBe(true);
  });

  it('false если даты пустые', () => {
    expect(
      hasFilledVacationPeriods([{ start_date: '', end_date: '' }]),
    ).toBe(false);
  });
});

describe('shouldShowVacationBanner', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('показывает баннер при включённом флаге и без отпусков', () => {
    vi.stubEnv('VITE_FEATURE_VACATION_BANNER', 'true');
    expect(shouldShowVacationBanner([])).toBe(true);
  });

  it('скрывает баннер при включённом флаге и хотя бы одном отпуске', () => {
    vi.stubEnv('VITE_FEATURE_VACATION_BANNER', 'true');
    expect(shouldShowVacationBanner([filledVacation])).toBe(false);
  });

  it('скрывает баннер при выключенном флаге', () => {
    vi.stubEnv('VITE_FEATURE_VACATION_BANNER', 'false');
    expect(shouldShowVacationBanner([])).toBe(false);
    expect(shouldShowVacationBanner([filledVacation])).toBe(false);
  });
});

describe('design mode', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('winter включает зимний режим', () => {
    vi.stubEnv('VITE_FEATURE_DESIGN_MODE', 'winter');
    expect(getAppDesignMode()).toBe('winter');
    expect(isWinterDesignEnabled()).toBe(true);
  });

  it('halloween — отдельный режим, не зимний', () => {
    vi.stubEnv('VITE_FEATURE_DESIGN_MODE', 'halloween');
    expect(getAppDesignMode()).toBe('halloween');
    expect(isWinterDesignEnabled()).toBe(false);
  });

  it('пустое или неизвестное значение → default', () => {
    vi.stubEnv('VITE_FEATURE_DESIGN_MODE', '');
    expect(getAppDesignMode()).toBe('default');
    vi.stubEnv('VITE_FEATURE_DESIGN_MODE', 'summer');
    expect(getAppDesignMode()).toBe('default');
  });

  it('нормализует пробелы и регистр', () => {
    vi.stubEnv('VITE_FEATURE_DESIGN_MODE', '  Winter ');
    expect(getAppDesignMode()).toBe('winter');
  });
});

describe('isBackupBannerEnabled', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('включён по умолчанию, если флаг не задан', () => {
    vi.stubEnv('VITE_FEATURE_BACKUP_BANNER', undefined);
    expect(isBackupBannerEnabled()).toBe(true);
  });

  it('включён явным true', () => {
    vi.stubEnv('VITE_FEATURE_BACKUP_BANNER', 'true');
    expect(isBackupBannerEnabled()).toBe(true);
  });

  it('полностью выключается флагом false', () => {
    vi.stubEnv('VITE_FEATURE_BACKUP_BANNER', 'false');
    expect(isBackupBannerEnabled()).toBe(false);
  });
});
