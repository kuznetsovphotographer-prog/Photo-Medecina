export const siteUrl = __SITE_URL__;
export const indexable = __INDEXABLE__;
export const author = 'Александр Кузнецов';
export const defaultTitle = 'Медицинская фотосъёмка в Москве — Александр Кузнецов';
export const defaultDescription = 'Фотосъёмка клиник и врачей в Москве: портреты, команда, работа с пациентами, интерьеры и оборудование. Свой свет, просмотр кадров на ноутбуке. От 15 000 ₽.';
export const absoluteUrl = (path: string) => siteUrl ? new URL(path, `${siteUrl}/`).href : undefined;
