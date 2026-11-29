import { createReadStream } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { buildFoodIndex, foodCandidates, foodKey, matchFeatures, matchScore } from '../food-matcher.mjs';

const directory = process.argv[2];
if (!directory) throw new Error('Usage: node scripts/train-food-model.mjs <FoodData Central CSV directory>');
const vietnameseFoods = JSON.parse(await readFile(new URL('./food-vn.json', import.meta.url), 'utf8'));

const typePriority = new Map([['foundation_food', 3], ['survey_fndds_food', 2], ['sr_legacy_food', 1]]);
const aliases = new Map([
  [167765, ['Dưa hấu']],
  [167831, ['Sườn nướng', 'Sườn heo nướng']],
  [168153, ['Kiwi xanh', 'Kiwi']],
  [168409, ['Dưa leo', 'Dưa chuột']],
  [168411, ['Đậu nành Nhật chín', 'Edamame']],
  [168483, ['Khoai lang nướng', 'Khoai lang']],
  [168878, ['Cơm trắng', 'Cơm tẻ', 'Cơm chín']],
  [168914, ['Bún gạo chín', 'Bún trắng', 'Bún tươi']],
  [168917, ['Hạt diêm mạch chín', 'Quinoa chín']],
  [168928, ['Mì Ý luộc không muối', 'Mì Ý luộc']],
  [169097, ['Cam tươi', 'Quả cam']],
  [169108, ['Chanh dây', 'Chanh leo']],
  [169118, ['Lê tươi', 'Quả lê']],
  [169124, ['Dứa', 'Quả thơm', 'Khóm']],
  [169704, ['Cơm gạo lứt', 'Cơm lứt']],
  [169711, ['Cơm nếp trắng', 'Xôi trắng', 'Nếp chín']],
  [169910, ['Xoài tươi', 'Xoài']],
  [169926, ['Đu đủ']],
  [169967, ['Bông cải xanh luộc', 'Súp lơ xanh luộc']],
  [169975, ['Bắp cải sống', 'Bắp cải']],
  [170393, ['Cà rốt sống', 'Cà rốt']],
  [170438, ['Khoai tây luộc']],
  [170457, ['Cà chua sống', 'Cà chua']],
  [170567, ['Hạnh nhân', 'Hạt hạnh nhân']],
  [171284, ['Sữa chua nguyên kem không đường', 'Sữa chua không đường']],
  [171413, ['Dầu ô liu', 'Dầu oliu']],
  [171477, ['Ức gà nướng bỏ da', 'Ức gà', 'Ức gà nướng', 'Roasted chicken breast']],
  [171688, ['Táo tươi có vỏ', 'Táo tươi', 'Quả táo']],
  [171705, ['Quả bơ', 'Trái bơ']],
  [171794, ['Thịt bò xay chín 90% nạc', 'Bò xay chín']],
  [171971, ['Tôm luộc', 'Tôm chín']],
  [172217, ['Sữa bò nguyên kem', 'Sữa tươi nguyên kem']],
  [172475, ['Đậu phụ cứng', 'Đậu phụ', 'Đậu hũ']],
  [173044, ['Ổi tươi', 'Ổi', 'Quả ổi']],
  [173423, ['Trứng gà chiên', 'Trứng chiên', 'Trứng ốp la']],
  [173424, ['Trứng gà luộc', 'Trứng luộc']],
  [173709, ['Cá ngừ hộp ngâm nước', 'Cá ngừ hộp']],
  [173757, ['Đậu gà luộc', 'Đậu gà chín']],
  [173806, ['Đậu phộng rang không muối', 'Lạc rang không muối']],
  [173944, ['Chuối tươi', 'Chuối', 'Chuối chín']],
  [174257, ['Đậu xanh luộc']],
  [174277, ['Nước tương', 'Xì dầu']],
  [174683, ['Nho tươi', 'Nho']],
  [174687, ['Mít tươi', 'Mít']],
  [175120, ['Cá thu Đại Tây Dương nướng', 'Cá thu nướng']],
  [175167, ['Cá hồi sống', 'Salmon raw', 'Raw salmon']],
  [175168, ['Cá hồi chín', 'Cá hồi', 'Cá hồi nướng', 'Salmon', 'Salmon cooked', 'Cooked salmon']],
  [175177, ['Cá rô phi nướng', 'Cá rô phi chín']],
  [2346396, ['Yến mạch cán dẹt', 'Yến mạch']],
  [2685573, ['Bông cải trắng sống', 'Súp lơ trắng']],
  [2705405, ['Sữa đậu nành không đường', 'Sữa đậu nành']],
  [2706457, ['Nước mắm']],
  [2707124, ['Phở có thịt', 'Phở']],
  [2707125, ['Phở không thịt']],
  [2707170, ['Lòng trắng trứng chín', 'Lòng trắng trứng']],
  [2707572, ['Nước dừa không đường', 'Nước dừa']],
  [2707610, ['Bánh mì kiểu Pháp', 'Bánh mì không nhân']],
  [2708166, ['Bánh tráng', 'Bánh đa nem']],
  [2708953, ['Cơm chiên gà', 'Cơm rang gà']],
  [2708954, ['Cơm chiên thịt heo', 'Cơm rang thịt lợn']],
  [2709234, ['Thanh long']],
  [2710077, ['Kim chi']],
  [2710375, ['Cà phê đen pha', 'Cà phê đen']]
]);

async function* csvRecords(name) {
  const input = createReadStream(join(directory, name), { encoding: 'utf8' });
  const lines = createInterface({ input, crlfDelay: Infinity });
  let record = '';
  let quoted = false;
  for await (const line of lines) {
    record += line;
    for (let quote = line.indexOf('"'); quote !== -1; quote = line.indexOf('"', quote + 1)) quoted = !quoted;
    if (quoted) {
      record += '\n';
      continue;
    }
    yield record;
    record = '';
  }
  if (quoted) throw new Error(`Unclosed CSV field in ${name}`);
}

const descriptions = new Map();
for await (const record of csvRecords('food.csv')) {
  const match = /^"(\d+)","([a-z_]+)",/.exec(record);
  if (!match || !typePriority.has(match[2])) continue;
  const [, id, type, description, date] = /^"(\d+)","([a-z_]+)","((?:[^"]|"")*)","[^"]*","([^"]*)"$/.exec(record);
  descriptions.set(Number(id), { name: description.replaceAll('""', '"').replace(/\s+/g, ' ').trim(), type, date, nutrients: new Map() });
}

// Values are per 100 g. USDA lists energy as kcal under one or more of these IDs.
const macros = [1003, 1005, 1004];
const energy = [1008, 2048, 2047];
const nutrients = new Set([...macros, ...energy]);
for await (const record of csvRecords('food_nutrient.csv')) {
  const row = /^"\d+","(\d+)","(\d+)","([0-9.eE+-]+)",/.exec(record);
  if (!row) continue;
  const [, fdcId, nutrientId, amount] = row;
  const food = descriptions.get(Number(fdcId));
  const nutrient = Number(nutrientId);
  const value = Number(amount);
  if (food && nutrients.has(nutrient) && Number.isFinite(value) && value >= 0 && !food.nutrients.has(nutrient)) {
    food.nutrients.set(nutrient, value);
  }
}

const titles = new Set();
const foods = [...descriptions].sort(([id, a], [otherId, b]) =>
  Number(aliases.has(otherId)) - Number(aliases.has(id)) || typePriority.get(b.type) - typePriority.get(a.type)
  || b.date.localeCompare(a.date) || otherId - id).flatMap(([id, { name, nutrients: data }]) => {
  const values = [energy.find(nutrient => data.has(nutrient)), ...macros].map(nutrient => data.get(nutrient));
  const key = foodKey(name);
  if (!key || titles.has(key) || values.some(value => value === undefined)) return [];
  titles.add(key);
  return [[id, name, values, ...(aliases.has(id) ? [aliases.get(id)] : [])]];
}).sort(([id], [otherId]) => id - otherId);

const missingAliases = [...aliases.keys()].filter(id => !foods.some(([fdcId]) => fdcId === id));
if (missingAliases.length) console.warn(`Skipped aliases without complete USDA rows: ${missingAliases.join(', ')}`);
if (!foods.length) throw new Error('No USDA foods with a complete nutrient profile were found.');
foods.push(...vietnameseFoods);

const { rows, byTerm } = buildFoodIndex(foods);
const idf = Object.fromEntries([...byTerm].sort(([a], [b]) => a.localeCompare(b)).map(([term, matches]) =>
  [term, Number((1 + Math.log((rows.length + 1) / (matches.size + 1))).toFixed(4))]));

// A shortened or reordered title is a positive example for its source food.
// Foods that contain the same query words provide plausible negative examples.
const training = [];
const validation = [];
for (const row of rows) {
  const terms = [...row.uniqueTerms];
  if (terms.length < 3) continue;
  const queries = [terms.slice(0, Math.max(2, Math.floor(terms.length / 2))), [terms[1], terms[0], terms[2]]];
  for (const query of queries) {
    const positive = matchFeatures(query, row, idf);
    const candidates = foodCandidates(query.map(term => byTerm.get(term))).filter(candidate => candidate !== row);
    const sampleId = typeof row.id === 'number' ? row.id : Number(row.id.slice(3));
    const pairs = sampleId % 7 === 0 ? validation : training;
    for (let index = 0; index < Math.min(5, candidates.length); index++) {
      const negative = matchFeatures(query, candidates[(sampleId + index) % candidates.length], idf);
      const difference = positive.map((value, feature) => value - negative[feature]);
      if (difference.some(value => value !== 0)) pairs.push(difference);
    }
  }
}
if (!training.length || !validation.length) throw new Error('The catalog did not provide enough distinct training pairs.');

// Fit a pairwise logistic ranker on the title-matching features.
const weights = [0, 0, 0];
for (let epoch = 0; epoch < 70; epoch++) {
  const gradient = [0, 0, 0];
  for (const difference of training) {
    const error = 1 / (1 + Math.exp(matchScore(difference, weights)));
    difference.forEach((value, index) => { gradient[index] += value * error; });
  }
  weights.forEach((weight, index) => { weights[index] += 2 * (gradient[index] / training.length - 0.02 * weight); });
}

const model = { version: 1, weights: weights.map(weight => Number(weight.toFixed(6))), idf };
await writeFile(new URL('../food-model.json', import.meta.url),
  `${JSON.stringify(model).slice(0, -1)},"foods":[\n${foods.map(food => JSON.stringify(food)).join(',\n')}\n]}\n`);
const correct = validation.filter(pair => matchScore(pair, model.weights) > 0).length;
console.log(`${foods.length} foods including ${vietnameseFoods.length} Vietnamese entries, ${training.length} training pairs, ${validation.length} held-out pairs.`);
console.log(`Synthetic held-out pair accuracy: ${(100 * correct / validation.length).toFixed(1)}%.`);
