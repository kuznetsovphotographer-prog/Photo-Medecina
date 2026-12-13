import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createScene } from './engine.mjs';
import { buildPortrait, buildAdvertising, buildEquipment } from './primary.mjs';
import { buildTeam, buildInterior, buildStudio } from './secondary.mjs';

const subjects = [
  ['portrety-vrachey', 'Портретная камера на штативе со студийным светом', buildPortrait],
  ['komandnaya-semka', 'Команда в медицинской форме на съёмочной площадке', buildTeam],
  ['reklamnaya-semka', 'Стоматологическое кресло и медицинский светильник', buildAdvertising],
  ['oborudovanie', 'Дентальный микроскоп на шарнирной стойке', buildEquipment],
  ['interery', 'Миниатюра медицинского кабинета', buildInterior],
  ['studiynaya-semka', 'Фотостудия с фоном, камерой и софтбоксами', buildStudio],
];
const figures = {};
const here = dirname(fileURLToPath(import.meta.url));
const assets = join(here, '../../../public/media/figures');
mkdirSync(assets, { recursive: true });
// Standalone SVGs remain useful without JavaScript and never enter the island
// payload. Their local style sheet also survives loading through an <img>.
const styles = readFileSync(join(here, '../../styles/medical-figures.css'), 'utf8')
  .replace(/\.medical-figure(?![-\w])/g, '.mf-art');
for (const [service, label, builder] of subjects) {
  const scene = createScene(label);
  builder(scene);
  const figure = scene.finish({ audit: process.argv.includes('--audit') });
  if (figure.parts < 40) throw new Error(service + ' needs at least 40 purposeful solid parts');
  const asset = '/media/figures/' + service + '.svg';
  writeFileSync(join(assets, service + '.svg'), '<svg xmlns="http://www.w3.org/2000/svg" class="mf-art medical-figure-svg" viewBox="0 0 ' + figure.width + ' ' + figure.height + '" width="' + figure.width + '" height="' + figure.height + '" style="width:100%;height:100%"><style>' + styles + '</style>' + figure.body + '</svg>');
  const { body, ...metadata } = figure;
  figures[service] = { ...metadata, asset:asset+'?v='+createHash('sha256').update(figure.body).digest('hex').slice(0,10) };
  console.log(service + ': ' + figure.parts + ' solids');
}
writeFileSync(join(here, 'figures.json'), JSON.stringify(figures));
console.log('Precomputed six medical figures; geometry kit is build-time only.');
