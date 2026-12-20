# model-code-sync: синхронізація моделей C4/UML і коду з використанням великих мовних моделей

Матеріали відтворення до статті N5 (С. Ю. Манаков, О. Г. Трофименко, П. О. Чикунов, А. І. Дика; готується до подання).

*Replication package for an article on LLM-assisted synchronization of C4 (Structurizr DSL) and UML (PlantUML) models with TypeScript code. Contains a reference implementation that is consistent with its models by construction (v1.0), a deterministic fact extractor and differ, the experiment cases, prompts, raw LLM outputs and evaluation scripts.*

## Об'єкт експерименту

Еталонна реалізація підсистеми вибору вибіркових дисциплін «Електронного деканату»:

- вимоги, варіанти використання й модель класів – еталон v1.0 статті N1 ([req-llm](https://github.com/manakovserhii-onua/req-llm), `E2_Кейс/еталон`);
- топологія контейнерів (edge, API-шлюз, сервіси, PostgreSQL, мікрофронтенди) – стенд C статті N2 ([qn-mfe](https://github.com/manakovserhii-onua/qn-mfe), `standc`).

У версії v1.0 код і моделі узгоджені за побудовою: `npm run check` дає 0 розбіжностей. Кожен випадок експерименту вносить контрольовану зміну в один артефакт, тому правильна відповідь відома заздалегідь.

## Склад

| Шлях | Зміст |
|---|---|
| `packages/domain/` | 14 доменних класів (модель класів N1 з типами атрибутів) |
| `packages/platform/` | спільний HTTP/JSON-маршрутизатор, доступ до PostgreSQL, виклики сервісів |
| `services/*-service/` | 5 сервісів: каталог, вибір, ІНП, повідомлення, інтеграція (Controller → Service → Repository) |
| `gateway/`, `edge/` | API-шлюз (автентифікація, маршрутизація, журнал змін, ролі) і віддача статичних ресурсів |
| `frontends/` | оболонка й 3 мікрофронтенди (Module Federation) |
| `compose.yml`, `db/schema.sql` | розгортання й схема БД |
| `model/workspace.dsl` | модель C4 (Structurizr DSL): System Context, Container, Component |
| `model/domain.puml` | модель класів (PlantUML) |
| `tools/` | вилучення фактів із коду й моделей, детерміноване порівняння, перевірка синтаксису моделей |
| `tests/` | модульні тести бізнес-правил (FR-06-FR-16, FR-24, NFR-04) |

Обсяг v1.0: 12 контейнерів, 4 зовнішні системи, 25 залежностей між контейнерами, 29 компонентів, 42 залежності компонентів, 14 класів, 14 асоціацій, 4 узагальнення; код застосунку з compose.yml і схемою БД разом із моделями – близько 27 тис. токенів (уміщується в один запит чату).

## Правила відповідності «модель – код»

| Елемент моделі | Код |
|---|---|
| контейнер | сервіс у `compose.yml` (технологія – мітка `c4.technology`) або тека `frontends/<ім'я>` (поле `x-technology` у `package.json`) |
| зовнішня система (ідентифікатор елемента DSL) | змінна середовища `EXT_<ID>_URL` |
| компонент | клас у `<контейнер>/src/<Клас>.ts` (крім `main.ts`) |
| залежність компонентів | відносний імпорт; виклик `env('X_URL')` → контейнер за адресою; використання типу `Db` → `db` (SQL) |
| залежність фронтендів | `remotes.ts` (`container: '...'`) → Module Federation; `config.ts` (`GATEWAY_URL`) → HTTP/JSON |
| протокол | схема адреси: `http` → HTTP/JSON, `https` → HTTPS, `smtp` → SMTP, `postgres` → SQL |
| клас, атрибут, тип | клас у `packages/domain/src`; властивості, крім `id`; `T \| null` ↔ `T [0..1]` |
| асоціація | властивість типу доменного класу (`T` → 1, `T \| null` → 0..1, `T[]` → *); протилежний кінець – протилежна властивість або тег `@inverse`; `@composition` – композиція |
| узагальнення | `extends` |

Залежності між контейнерами в моделі – це явні зв'язки контейнерів разом із зв'язками компонентів, піднесеними до рівня контейнерів. Люди та їхні зв'язки не порівнюються.

## Відтворення

Потрібен Node.js 22.18+ (TypeScript виконується без збирання). Для перевірки синтаксису моделей – Java 17+, [Structurizr CLI](https://github.com/structurizr/cli) і [PlantUML](https://github.com/plantuml/plantuml).

```bash
npm install
npm run check                        # типи, тести, 0 розбіжностей «код – модель»
node tools/extract-code-facts.ts .   # факти з коду (JSON)
node tools/extract-model-facts.ts .  # факти з моделей (JSON)
node tools/diff-facts.ts .           # перелік розбіжностей
STRUCTURIZR_CLI=.../structurizr.sh PLANTUML_JAR=.../plantuml.jar tools/validate-models.sh .
docker compose up                    # запуск (необов'язково для експерименту)
```

## Ліцензія

Код – MIT; моделі, випадки, промпти, відповіді моделей і результати – CC BY 4.0 (див. `LICENSE`).
