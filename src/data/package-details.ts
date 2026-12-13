import type { Package } from './content';

/** Expand the existing package terms without changing price, time or photo limits. */
export function packageDetails(pack: Package) {
  const duration = `${pack.hours} ${pack.hours === 1 ? 'час' : 'часа'}`;
  const scenarios = {
    minimal: 'Снимем портреты, кабинет или отдельный сюжет.',
    base: 'Совместим портреты сотрудников и рабочие сцены.',
    full: 'Снимем команду, рабочие сцены, интерьеры и оборудование.',
  };
  return [
    { icon: 'discussion', title: 'Консультация и подготовка', text: 'Согласуем список кадров и подготовку сотрудников.' },
    { icon: 'clock', title: `${duration} съёмки`, text: scenarios[pack.id] },
    { icon: 'light', title: 'Профессиональная техника и свет', text: 'Привезу камеру, оптику и свет для вашей площадки.' },
    { icon: 'focus', title: 'Помощь во время съёмки', text: 'Помогу с позами, кадры сразу покажу на ноутбуке.' },
    { icon: 'retouch', title: `До ${pack.photos} фото в базовой обработке`, text: `Цвет и свет всей серии, детальная ретушь — до ${pack.retouch} кадров.` },
    { icon: 'screen', title: 'Приватная галерея', text: 'Полный размер и версия для сайта — по закрытой ссылке.' },
  ];
}
