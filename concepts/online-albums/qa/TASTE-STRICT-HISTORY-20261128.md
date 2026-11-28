# Проверка дизайна онлайн-альбомов

## Исправление 21 предупреждения и полный аудит - 28.11.2026

Ветка `site/unified-work`, HEAD `5af1c8e43ac7c8182efcc88456fc01e7bf37e3b4` плюс локальные изменения концепции. Работали локально, без новых веток, коммитов, push и публикации. Область включает незакоммиченные и новые файлы; сравнение выполнялось со снимком перед задачей, а не только с HEAD.

Класс страницы **service / other**. Сохранены бумажная палитра, зелёный текст, Onest и Caveat в личной записке. Все фотографии локальные и демонстрационные, люди и истории вымышлены; внешние фотографии и сервисы не подключались.

**Исходная цель 0 WARN полностью не достигнута: 16 из 21 исходного сигнала закрыты, 5 диагностических сигналов сохранены.** Они перечислены по одному ниже; объяснение не считается устранением. Исходный gate был PASS с 21 WARN. **Свежий GATE: PASS, 0 FAIL, 6 WARN; waivers []** на окончательном CSS после исправления кадрирования. Запись gate: `2026-11-28T18:34:23.541Z` (UTC), `reused=false`, `round=0`. Шесть групп состоят из пяти сохранённых сигналов исходного списка и нового предупреждения о ссылке process. Запуск явно активирован через `--start` без `--new`; прежний OFF заархивирован и не использовался как PASS. Прежний PASS до IAB-правки не подменяет этот свежий результат.

Baseline gate: 28.11.2026 17:11:29 UTC; SHA-256 `5283bd12fa08be5b66db026ce9657b15669bea72b8e9955cb368e349569c31f1`. Нумерация реестра соответствует `found.warns` сохранённого baseline-gate.json. Старый реестр 65 FAIL ниже сохраняется как история, но прежние значения и версии не подтверждают результат этой итерации.

### Реестр всех 21 исходных предупреждений

| № | Check | Исходное место | Статус и фактическое решение |
| --- | --- | --- | --- |
| 1 | `scroll-reveal` | `section#details > div.wrap > div.detail-layout > figure.detail-photograph.develop` | **Сигнал сохранён**. Штатный picture-develops сохранён. Его вход разрешён классом страницы, still и reduced motion проверены. Не удаляем работающий момент ради противоречащего сигнала. |
| 2 | `no-visual` | `section#home "Онлайн-альбомы для близких."` | **Закрыт**. Hero показывает более крупные фото; на портретном планшете использованы два ряда вместо узкой полосы. В full3 no-visual отсутствует. |
| 3 | `no-visual` | `section#albums "У хорошего бывают разные поводы"` | **Закрыт**. Фотографии обложек увеличены в пределах общей сетки; нижние малополезные подписи убраны. В full3 no-visual отсутствует. |
| 4 | `cta` | `section#process "Вы приносите воспоминания. Мы собираем а"` | **Закрыт**. После шагов процесса есть действующее «Составить заметку», ведущее к локальному инструменту. CTA проверен; отдельный новый links WARN указан ниже. |
| 5 | `copy-headline` | `h1#hero-title "Онлайн-альбомы для близких."` | **Сигнал сохранён**. H1 и title явно называют онлайн-альбомы для близких. Unicode аргументов проверен; словарь/разбор copy-headline не поддерживает кириллицу. Отдельный copy-lint даёт 0 FAIL, 0 WARN. |
| 6 | `section-gaps` | `section#home / section#albums` | **Закрыт**. Изменены фактические размеры фото и отступы по их содержимому, без пустых заполняющих блоков. В full3 section-gaps отсутствует на всех пяти размерах. |
| 7 | `section-gaps` | `section#albums / section#details` | **Закрыт**. Обложки и фотографии уплотняют экран; поля по сторонам смены фона согласованы. В full3 section-gaps отсутствует. |
| 8 | `links` | `nav#site-navigation > a.button.button--small "Собрать альбом"` | **Закрыт**. Повторный CTA удалён из header; полезное основное действие остаётся в hero. Исходной nav-ссылки в новом отчёте нет. |
| 9 | `links` | `div.hero-text > div.hero-intro > div.button-row.btn-row > a.button.btn "Собрать альбом"` | **Сигнал сохранён**. Hero ведёт в существующий #start, содержащий локальную заметку. Проверщик предупреждает о любом переходе в footer, независимо от полезного содержимого. |
| 10 | `links` | `div.wrap > div.detail-layout > div.detail-copy > a.text-link.link "Рассказать свою историю"` | **Сигнал сохранён**. Ссылка из деталей ведёт в работающий локальный инструмент #start. То же общее правило footer сохраняет диагностический WARN. |
| 11 | `photo-set` | `div.wrap.g2 > div.faq-layout > div.faq-intro > img "letters.webp"` | **Закрыт**. Прозрачный предмет больше не выдаёт себя за фотографию в основной композиции FAQ. Согласованы тон и реальные размеры фото; архив сохранён чёрно-белым. В full3 photo-set отсутствует. |
| 12 | `nav-current` | `header.site-header.nav` | **Закрыт**. Навигация отмечает текущий раздел aria-current=location и подчёркиванием; скролл, переходы и мобильное меню проверены. |
| 13 | `visual-caption` | `div.album-grid > article.album-card.album-card--travel > div.album-cover.cover-travel > span.cover-bottom "дороги, разговоры, долгие дни"` | **Закрыт**. Нижняя фраза под фотографией travel удалена; название и смысл обложки сохранены. В full3 visual-caption отсутствует. |
| 14 | `visual-caption` | `div.album-grid > article.album-card.album-card--family > div.album-cover.cover-family > span.cover-bottom "готовим, разговариваем, сохраняем"` | **Закрыт**. Нижняя фраза под фотографией family удалена; название истории и alt сохранены. В full3 visual-caption отсутствует. |
| 15 | `visual-caption` | `div.album-grid > article.album-card.album-card--archive > div.album-cover.cover-archive > span.cover-bottom "узнавать близких заново"` | **Закрыт**. Нижняя фраза под фотографией archive удалена; название и alt сохранены. В full3 visual-caption отсутствует. |
| 16 | `skip-link` | `header.site-header.nav > div.wrap.header-inner > a.skip-link "К содержимому"` | **Сигнал сохранён**. Настоящий русский skip-link работает первым Tab, по Enter переводит фокус в main, следующий Tab обходит nav. Regex проверщика не содержит русского языка; английская подмена не добавлялась. |
| 17 | `action-repeat` | `nav#site-navigation > a.button.button--small:nth-of-type(4) "собрать альбом"` | **Закрыт**. В header больше нет второго «Собрать альбом». Первое основное действие показано один раз. В full3 action-repeat отсутствует. |
| 18 | `section-gaps` | `section#details / section#process` | **Закрыт**. Мобильный верхний отступ details и размер изображения согласованы по фактическим краям; в full3 section-gaps отсутствует. |
| 19 | `visual-caption` | `div.hero-text > div.memory-strip > figure.memory-frame.memory-frame--three > p.memory-label "Ещё одну историю, мам"` | **Закрыт**. Подписи hero убраны, фото увеличены, содержательные alt сохранены. Соседний ряд больше не воспринимается как подпись к предыдущей фотографии. |
| 20 | `visual-caption` | `div.hero-text > div.memory-strip > figure.memory-frame.memory-frame--four > p.memory-label "Хочется запомнить всё"` | **Закрыт**. Та же правка соседних фото hero; в full3 visual-caption отсутствует. |
| 21 | `empty-area` | `footer#start "Что хорошего сохраним?"` | **Закрыт**. В closing реальная демонстрационная семейная фотография, на высоком планшете текст и фото стоят рядом, инструмент ниже. Закрыта пустота без фиктивного текста или растянутого декора; full3 empty-area отсутствует. |

### Полный consistency и его пределы

Первый полный запуск (`full1`) дал **2 FAIL и 12 raw WARN**. Один FAIL относился к локальному назначению form; две реальные находки - отступ внутри записки на 390 px и слишком светлый вид архивного кадра на 768 px - исправлены. Второй полный запуск (`full2`) дал **1 FAIL и 11 raw WARN**, но проверял CSS до дополнительного осмотра справа в чате.

В live IAB на CSS viewport **521x695** обнаружена отдельная настоящая обрезка головы мужчины в фотографии у моря. Для `.memory-frame--two .memory-photo img` установлен `object-position:50% 0`; повторный ручной осмотр в IAB подтвердил оба лица целиком. Это дополнительная проверка кадрирования, а не полный функциональный прогон на восьмом размере. После этой единственной CSS-правки заново выполнены native-final4, layout/perf/copy/moments и **полный full3**. Runtime после него не менялся.

**Полный повторный consistency (`full3`): 1 FAIL и 11 raw WARN, exit 1. Это не полный PASS.** Пять ширин: 1440, 1024, 820, 768 и 390 px. Оставшиеся сигналы:

- `forms` - один FAIL: универсальный checker требует от form сетевой отправки или почты. По контракту это локальный составитель заметки и TXT, с явным пояснением без отправки. Подключение backend, фиктивной отправки или mailto не выполнялось.
- `scroll-reveal` - пять WARN, по одному на каждом размере, о штатном picture-develops. Готовый still и reduced motion доступны.
- `copy-headline` - два WARN о категории/словах: корректная кириллица не распознаётся правилом. H1 не подменялся английским для проверки.
- `links` - три WARN о действующих переходах к #start внутри footer: два прежних из hero/details и один новый из process. Новый process-сигнал указан отдельно и не включён в исходные 21 как будто он существовал раньше.
- `skip-link` - один WARN из-за regex без русского языка. Фактическое клавиатурное поведение проверено отдельными сценариями.

В полном повторе нет `no-visual`, `cta`, `section-gaps`, `photo-set`, `nav-current`, `visual-caption`, `action-repeat`, `empty-area`, ошибок источников фото и контейнерных краёв. Ошибок страниц на пяти размерах нет. Отключающие флаги и скрывающие исключения не использовались; список непроверенных сценариев пуст. Reduced motion: 6 экранов, notRead 0; hidden: 12 экранов; slow: 10 остановок, late 0. Sweep 1280/1152/896 и narrow 320x640 - без ошибок и findings.

### Команда полного повторного аудита

Запущено из `concepts/online-albums/`. Личная абсолютная часть пути к установленному skill заменена параметром; остальные аргументы соответствуют receipt full3:

```powershell
node "<каталог-skill>/scripts/consistency.mjs" index.html --page service --category "онлайн-альбомы" --primary "Собрать альбом" --widths 1440,1024,820,768,390 --rhythm-widths 1440,1024,820,768,390 --profile .taste-skill/chrome-21-full3 --out .taste-skill/warnings-21-full3 --stops
```

Это полный запуск с пятью основными и rhythm-ширинами, `--stops`, без `--quick` и без отключающих проверку флагов. Он также выполняет reduced motion, hidden, slow, sweep и narrow-сценарии, указанные выше.

### Остальные свежие проверки

- **Функциональный QA 29/29 PASS** на 1440x900, 1024x768, 820x1180, 768x1024, 390x844, 375x812 и 320x740. Подробные сценарии, команда и ограничения - в [RESULTS.md](RESULTS.md).
- FAQ намеренно стал нативным exclusive accordion: доступен каждый из четырёх полных ответов, одновременно открыт один. Проверены мышь, Enter/Space, обычная геометрия, no-JS и стресс с увеличенным текстом. Это явная замена старого ожидания четырёх одновременно открытых ответов, а не пропуск тестов.
- Все 16 SHA-256 источников ниже стабильны во время native-final4. Семь общих runtime-источников полного consistency и остальных проверок совпали с ними и не менялись во время запусков. Документация о результатах оформляется после проверки runtime.
- Двенадцать Chromium ERR_ABORTED при искусственных переходах зарегистрированы отдельно: пять уникальных URL перепроверены GET 200 и SHA-256 тела против исходника. Это не заявлено как отсутствие отмен.
- **Layout: пять размеров, 0 findings.** Геометрия дополнительно проверена глазами на снимках; автоматический отчёт не заменяет этот просмотр.
- **Perf: 0 FAIL, 2 WARN** - шесть файлов локальных шрифтов, 135.5 KiB, по одному предупреждению на размер. Это локальный CPU-прогон, не полевые показатели пользователей. Медиана CLS 0.000 на обоих размерах; desktop range 0.000-0.008, mobile range 0.000-0.000. Ненулевое значение отдельного desktop-запуска не скрывается медианой.
- **Copy-lint: 0 FAIL, 0 WARN.** Его результат не подменяет ограничения другого правила copy-headline.
- **Moments check: 0 FAIL, 1 WARN.** Статический анализатор не видит modulepreload, создаваемый head-скриптом. Runtime-предзагрузка остаётся, а при отключённом JavaScript не создаёт policy-ошибок.

План: [design-21-warnings-20261128](../../../.codex/jev/design-21-warnings-20261128.md). Jev на подтверждённом Codex-backend одобрил требования; outline остался inconclusive. **Формального одобрения всего плана нет.** Ревью остаётся рекомендательным и не заменяет результаты исполнения.

### Версия проверенных источников

Пути относительно `concepts/online-albums/`. SHA-256 относятся к свежему native-final4; это 16 конкретных файлов, а не заявление о хешировании всего репозитория.

| Файл | SHA-256 |
| --- | --- |
| `index.html` | `306132cf378eddcb017c759cd37dc28156ac2745d57a743c10d86696391c70c6` |
| `styles.css` | `1440b7d387a7a8344d559ade19e75244409ea64e1b087e2e5021f16d8716ab96` |
| `app.js` | `bb419f4a9a2a3b010338a11242410769ac26de18499ef1dd70970a9cd8f34e78` |
| `media-manifest.json` | `5623b7a63793ca3e828938b64494cd028286a19c1b59c261d26ee94ef7491e56` |
| `prepare_media.py` | `7f0c880c5c4d7d06ad249be62c99bf1b8a25909a47d573ab3982f68fcc17515e` |
| `README.md` | `dd9a7078fb4685b2b8938eb80e1fed9b268fa38a264aa59d02f0271c1beb8eec` |
| `qa/check.mjs` | `155e86de86d6a3eb309c4d60768d66ed247070195cd89f7040441b8bff605412` |
| `../../assets/stories/mothers-recipe/story.json` | `64e80fe9ce19468ca7e4d20ad72f68fcbeaa8cef82685dad8c49261b639d8d91` |
| `../../assets/stories/mothers-recipe/prompts.json` | `c53c62c1a55985b35fc36d6cc46b94d08458c94809b0ea57bcf1980741f2fe06` |
| `assets/motion/motion.css` | `948bfb7192c908934206ef5776ac28bdd8c3499483d7347cbb24e7b6fb5c6810` |
| `assets/motion/motion.js` | `e4453f1ac91d81002c5a75dccc1263285267999a8bb2453278ab63232e7062cc` |
| `assets/moments/moments.js` | `5c38a832b7e7b4e561c4336c75628e36915dab6f1b64ffa7af50b6b1f49766da` |
| `assets/moments/lib.js` | `22c172166ded3c0ea70925e9a04c37baac291ca6fa9b5a0e4c487a52acf69220` |
| `assets/moments/picture-develops/moment.js` | `dbb1d080df3b2ed139850f863ae3b5ac25d5191f1c1fb7092591bb6a404910c4` |
| `assets/moments/picture-develops/moment.css` | `953f260d8501a9b3fb621cbd0dbf99512457ed41365bfe1c8d74814d5af6968e` |
| `assets/moments/picture-develops/meta.json` | `445636c01360436d32edc284bedbb894200c6b6fd409b42e23afd937f03cdcad` |

Полные JSON, снимки, baseline и receipts сохранены в закрытой локальной папке аудита. В репозиторий личные абсолютные пути не добавляются. Другие сайты, цены, исходники изображений и vendor-код этой задачей не заменялись.

## История - исправление исходных 65 FAIL

Ниже сохранён прежний реестр и результаты с исходной датой. Эта часть **неактуальна как сводка текущих WARN**; действующий результат этой итерации приведён выше. Не переносить старые PASS или прежние 21 WARN на обновлённые исходники.

### Проверка дизайна онлайн-альбомов

#### Итерация исправления 65 замечаний - 28.11.2026

Ветка `site/unified-work`, база `5af1c8e` плюс локальные файлы. Исходный список: 65 FAIL от 28.11.2026 15:31 UTC; SHA-256 исходного JSON `d83c0ba5dfdeaefb7cc0c810c80c2bb7db8d7f255156037e3f988e2293d85327`. Таблица ниже покрывает все исходные пункты, включая повторные причины на разных элементах.

**GATE: PASS. Открытых FAIL: 0; WARN: 21. Waivers не добавлялись.** Исходные 65 пунктов закрыты в проверенном сценарии gate: 1440x900 и 390x844, включая узкую проверку 320 px. Старый FAIL и старый функциональный PASS не используются как результат новой версии.

Класс страницы service/other. Сохранены бумажная палитра, зелёный текст, Onest и Caveat в записке. Фотографии принадлежат локальной демонстрационной библиотеке; новые внешние фотографии и сервисы не подключались. Эффектов WebGL нет. Hero входит один раз, фото в details проявляется через локальный picture-develops (film). Vendor-файлы скопированы без изменений.

План прошёл требования, outline, четыре detail и finalize на подтверждённом Codex-backend. Это рекомендательное ревью плана, не подмена исполнения проверок.

#### Реестр исходных 65 пунктов

| № | Check | Исходное место | Изменение | Свежая проверка |
| --- | --- | --- | --- | --- |
| 1 | `nav` | `header.site-header > div.wrap.header-inner > a.wordmark "повод . личные альбомы"` | Fixed header, одна .wrap, отдельная подпись бренда, общий closing | Закрыт: свежий gate без FAIL |
| 2 | `spill` | `section#home > div.wrap.memory-strip > figure.memory-frame.memory-frame--one > img.tape.tape--top "img: tape.webp"` | Прямые фотографии и декор внутри собственных рамок; без rotate/offset | Закрыт: свежий gate без FAIL |
| 3 | `spill` | `section#home > div.wrap.memory-strip > figure.memory-frame.memory-frame--three > img.tape.tape--top "img: tape.webp"` | Прямые фотографии и декор внутри собственных рамок; без rotate/offset | Закрыт: свежий gate без FAIL |
| 4 | `spill` | `section#home > div.wrap.memory-strip > img.hero-blossom "img: apple-blossom.webp"` | Прямые фотографии и декор внутри собственных рамок; без rotate/offset | Закрыт: свежий gate без FAIL |
| 5 | `spill` | `div.album-grid > article.album-card.album-card--travel > div.album-cover.cover-travel > img.cover-ticket "img: ticket.webp"` | Прямые фотографии и декор внутри собственных рамок; без rotate/offset | Закрыт: свежий gate без FAIL |
| 6 | `spill` | `div.wrap.detail-layout > div.paper-composition > div.letter-paper > img.note-tape "img: tape.webp"` | Прямые фотографии и декор внутри собственных рамок; без rotate/offset | Закрыт: свежий gate без FAIL |
| 7 | `spill` | `section#details > div.wrap.detail-layout > div.paper-composition > div.letter-paper "Дед читал эту книжку каждый вечер. И каж"` | Прямые фотографии и декор внутри собственных рамок; без rotate/offset | Закрыт: свежий gate без FAIL |
| 8 | `spill` | `section#details > div.wrap.detail-layout > div.paper-composition > img.detail-letters "img: letters.webp"` | Прямые фотографии и декор внутри собственных рамок; без rotate/offset | Закрыт: свежий gate без FAIL |
| 9 | `copy-fact` | `h1#hero-title "Альбомы о самом хорошем."` | Факт 3 демо/телефон/компьютер в hero, envelope виден и на телефоне | Закрыт: свежий gate без FAIL |
| 10 | `heading-scale` | `h2#start-title "Что хорошего сохраним?"` | Единый размер h2, меньшие заголовки обложек | Закрыт: свежий gate без FAIL |
| 11 | `top-stagger` | `section#home > div.wrap.memory-strip "там, где все рядом то самое лето ещё одн"` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |
| 12 | `off-grid` | `section#start > div.wrap.start-layout > div.start-copy > img.start-envelope "img: envelope.webp"` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |
| 13 | `right-edge` | `section#home > div.wrap.memory-strip > img.hero-blossom "img: apple-blossom.webp"` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |
| 14 | `tilt` | `section#home > div.wrap.memory-strip > figure.memory-frame.memory-frame--one "там, где все рядом"` | Прямые фотографии и декор внутри собственных рамок; без rotate/offset | Закрыт: свежий gate без FAIL |
| 15 | `tilt` | `section#home > div.wrap.memory-strip > figure.memory-frame.memory-frame--three "ещё одну историю, мам"` | Прямые фотографии и декор внутри собственных рамок; без rotate/offset | Закрыт: свежий gate без FAIL |
| 16 | `visual-caption` | `section#home > div.wrap.memory-strip > figure.memory-frame.memory-frame--one > figcaption "там, где все рядом"` | Подписи перенесены перед фотографиями, нижних figcaption нет | Закрыт: свежий gate без FAIL |
| 17 | `visual-caption` | `section#home > div.wrap.memory-strip > figure.memory-frame.memory-frame--two > figcaption "то самое лето"` | Подписи перенесены перед фотографиями, нижних figcaption нет | Закрыт: свежий gate без FAIL |
| 18 | `visual-caption` | `section#home > div.wrap.memory-strip > figure.memory-frame.memory-frame--three > figcaption "ещё одну историю, мам"` | Подписи перенесены перед фотографиями, нижних figcaption нет | Закрыт: свежий gate без FAIL |
| 19 | `visual-caption` | `section#home > div.wrap.memory-strip > figure.memory-frame.memory-frame--four > figcaption "хочется запомнить всё"` | Подписи перенесены перед фотографиями, нижних figcaption нет | Закрыт: свежий gate без FAIL |
| 20 | `hero-enter` | `section#home` | Неизменённый локальный motion и реальный picture-develops на фото | Закрыт: свежий gate без FAIL |
| 21 | `moment-none` | `(the page)` | Неизменённый локальный motion и реальный picture-develops на фото | Закрыт: свежий gate без FAIL |
| 22 | `hero-screen` | `section#home "Онлайн-альбомы из ваших фотографий Альбо"` | Hero 1H, секции 1H/2H, process двумя группами, форма внутри footer.closing | Закрыт: свежий gate без FAIL |
| 23 | `section-height` | `footer.site-footer "повод.личные альбомыПосмотреть примерыСл"` | Hero 1H, секции 1H/2H, process двумя группами, форма внутри footer.closing | Закрыт: свежий gate без FAIL |
| 24 | `section-height` | `section#details "Фотографии помнят большеБилетик, почерк,"` | Hero 1H, секции 1H/2H, process двумя группами, форма внутри footer.closing | Закрыт: свежий gate без FAIL |
| 25 | `section-height` | `section#process "Вы приносите воспоминания.Мы собираем ал"` | Hero 1H, секции 1H/2H, process двумя группами, форма внутри footer.closing | Закрыт: свежий gate без FAIL |
| 26 | `section-height` | `section#home "Онлайн-альбомы из ваших фотографий Альбо"` | Hero 1H, секции 1H/2H, process двумя группами, форма внутри footer.closing | Закрыт: свежий gate без FAIL |
| 27 | `section-height` | `section#start "У каждой истории своё началоЧто хорошего"` | Hero 1H, секции 1H/2H, process двумя группами, форма внутри footer.closing | Закрыт: свежий gate без FAIL |
| 28 | `one-section` | `section#process "Вы приносите воспоминания.Мы собираем ал"` | Hero 1H, секции 1H/2H, process двумя группами, форма внутри footer.closing | Закрыт: свежий gate без FAIL |
| 29 | `one-section` | `footer.site-footer "повод.личные альбомыПосмотреть примерыСл"` | Hero 1H, секции 1H/2H, process двумя группами, форма внутри footer.closing | Закрыт: свежий gate без FAIL |
| 30 | `one-section` | `section#albums "У хорошегобывают разные поводыБольшое пу"` | Hero 1H, секции 1H/2H, process двумя группами, форма внутри footer.closing | Закрыт: свежий gate без FAIL |
| 31 | `container-edges` | `header.site-header "К содержимому повод.личные альбомы Меню "` | Fixed header, одна .wrap, отдельная подпись бренда, общий closing | Закрыт: свежий gate без FAIL |
| 32 | `container-edges` | `footer.site-footer "повод.личные альбомыПосмотреть примерыСл"` | Fixed header, одна .wrap, отдельная подпись бренда, общий closing | Закрыт: свежий gate без FAIL |
| 33 | `container-edges` | `section#home "Онлайн-альбомы из ваших фотографий Альбо"` | Fixed header, одна .wrap, отдельная подпись бренда, общий closing | Закрыт: свежий gate без FAIL |
| 34 | `container-edges` | `header.site-header > div.wrap.header-inner > a.skip-link "К содержимому"` | Fixed header, одна .wrap, отдельная подпись бренда, общий closing | Закрыт: свежий gate без FAIL |
| 35 | `container-edges` | `section#details > div.wrap.detail-layout > div.paper-composition > div.letter-paper "Дед читал эту книжкукаждый вечер.И кажды"` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |
| 36 | `row-lines` | `section#home > div.wrap.memory-strip "там, где все рядом то самое лето ещё одн"` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |
| 37 | `split-pair` | `section#details > div.wrap.detail-layout "Фотографии помнят большеБилетик, почерк,"` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |
| 38 | `split-pair` | `section#process > div.wrap > div.section-heading "Вы приносите воспоминания.Мы собираем ал"` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |
| 39 | `split-pair` | `section#albums > div.wrap > div.section-heading "У хорошегобывают разные поводыБольшое пу"` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |
| 40 | `split-pair` | `section#process > div.wrap > div.faq-layout "Перед началом Если фотографии совсем раз"` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |
| 41 | `no-visual` | `section#start "Что хорошего сохраним?"` | Факт 3 демо/телефон/компьютер в hero, envelope виден и на телефоне | Закрыт: свежий gate без FAIL |
| 42 | `heading-scale` | `div.album-grid > article.album-card.album-card--travel > div.album-cover.cover-travel > h3 "Где-то у моря"` | Единый размер h2, меньшие заголовки обложек | Закрыт: свежий gate без FAIL |
| 43 | `off-grid` | `section#details > div.wrap.detail-layout > div.paper-composition > figure.detail-photograph` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |
| 44 | `right-edge` | `section#details > div.wrap.detail-layout > div.paper-composition > div.letter-paper "Дед читал эту книжку каждый вечер. И каж"` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |
| 45 | `tilt` | `section#home > div.wrap.memory-strip > figure.memory-frame.memory-frame--two "то самое лето"` | Прямые фотографии и декор внутри собственных рамок; без rotate/offset | Закрыт: свежий gate без FAIL |
| 46 | `edge-right` | `#home figure.memory-frame.memory-frame--one "там, где все рядом"` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |
| 47 | `edge-right` | `#home figure.memory-frame.memory-frame--two "то самое лето"` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |
| 48 | `edge-left` | `#home figure.memory-frame.memory-frame--three "ещё одну историю, мам"` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |
| 49 | `edge-left` | `#home figure.memory-frame.memory-frame--four "хочется запомнить всё"` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |
| 50 | `edge-left` | `#albums p "Большое путешествие или обычное "` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |
| 51 | `edge-left` | `#albums p "Семья и события"` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |
| 52 | `edge-left` | `#albums p "Старые фотографии"` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |
| 53 | `edge-left` | `#details div.paper-composition "Дед читал эту книжкукаждый вечер"` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |
| 54 | `edge-left` | `#process p "Можно начать с папки в телефоне."` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |
| 55 | `edge-left` | `#process h3 "Смотрите первый вариант"` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |
| 56 | `edge-left` | `#process h3 "Открываете готовую историю"` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |
| 57 | `edge-left` | `#process p "Альбом живёт в браузере. Его мож"` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |
| 58 | `edge-right` | `#start div.start-copy "У каждой истории своё началоЧто "` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |
| 59 | `edge-left` | `#start form.brief-form "Маленькая заметка о будущем альб"` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |
| 60 | `screen-height` | `#albums section.section.albums-section "У хорошегобывают разные поводыБо"` | Hero 1H, секции 1H/2H, process двумя группами, форма внутри footer.closing | Закрыт: свежий gate без FAIL |
| 61 | `neighbour` | `#details section.section.details-section "Фотографии помнят большеБилетик,"` | Hero 1H, секции 1H/2H, process двумя группами, форма внутри footer.closing | Закрыт: свежий gate без FAIL |
| 62 | `neighbour` | `#start section.section.start-section "У каждой истории своё началоЧто "` | Hero 1H, секции 1H/2H, process двумя группами, форма внутри footer.closing | Закрыт: свежий gate без FAIL |
| 63 | `hero-fold` | `#home section.hero "Онлайн-альбомы из ваших фотограф"` | Hero 1H, секции 1H/2H, process двумя группами, форма внутри footer.closing | Закрыт: свежий gate без FAIL |
| 64 | `edge-left` | `#home figure.memory-frame.memory-frame--two "то самое лето"` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |
| 65 | `edge-right` | `#home figure.memory-frame.memory-frame--three "ещё одну историю, мам"` | Общая сетка 12 колонок, gap 24/12, единый split 6/6, ровные ряды | Закрыт: свежий gate без FAIL |

#### Актуальные проверки и версия

- Gate: **PASS**, 0 FAIL, 21 WARN. Закрыты все исходные 65 записей. Checker и kit не менялись, исключающие атрибуты и waivers не добавлялись.
- Layout: **0 findings** на 1440x900, 1024x768, 820x1180, 768x1024, 390x844; горизонтального переполнения нет. Снимки просмотрены.
- Штатный функциональный QA: **25/25 PASS** на семи размерах, от 320x740 до 1440x900. Проверены альбомы 4/3/3, клавиатура/фокус, меню, FAQ, слоты, 600 символов, скачивание, изменение высоты поля, reduced motion и отсутствие JavaScript. Точные версии и повторно проверенные отмены загрузки - в [RESULTS.md](RESULTS.md).
- Perf: **0 FAIL, 4 WARN** суммарно по двум размерам. FCP/LCP (медиана трёх локальных CPU-запусков): 68/80 ms на 1440 и 52/56 ms на 390; CLS 0.000. Это локальное измерение, не полевые показатели сайта. Сохранены предупреждения о шести файлах двух шрифтов (135.5 KiB) и двух больших фото обложек train/wedding.
- Copy-lint: **0 FAIL, 0 WARN**. Голос спокойный, личный; конкретные семейные события и слова пользователя. Клиенты, отзывы, число заказов и цены не выдумывались.
- В IAB справа показан новый hero, открыт семейный альбом, проверено перелистывание с первой страницы на вторую. После закрытия альбома оставлена начальная страница. Личный браузер не использовался.

Добавлены семь технических размерных вариантов прежних PNG: широкий letters-wide и шесть компактных UI-версий. Сейчас 40 WebP. Старые 33 WebP и дополнительный wide после дальнейшей оптимизации сохранены побайтно; 20 оригинальных источников неизменны. Все 40 файлов совпадают с манифестом по размерам и SHA, 7 vendor-файлов совпадают с установленным skill. Сам reader и его данные не переписывались.

Версия рабочих файлов после проверок (база HEAD 5af1c8e плюс локальные изменения):

| Файл | SHA-256 |
| --- | --- |
| `index.html` | `fdf899c3a8c459a9579f3eb6823930076e286f60b6c71cae00e4b838fc0aeaac` |
| `styles.css` | `0d826d827f51977ceaf0f20d6cc8cbebc45d632750ae6b565d31f55939cb44e3` |
| `app.js` | `fe48ba3cfaab70fe6773951167e75aa765f98fecded62e156d56ae0a251eb29c` |
| `prepare_media.py` | `7f0c880c5c4d7d06ad249be62c99bf1b8a25909a47d573ab3982f68fcc17515e` |
| `media-manifest.json` | `5623b7a63793ca3e828938b64494cd028286a19c1b59c261d26ee94ef7491e56` |
| `qa/check.mjs` | `8c8542d75b0e84b70a8570800bb4cc3917c381e57c2ac4f961d416294e303fa8` |
| `share.jpg` | `2bb87398bc659fad35f4583248b5a1f6be49ce47a77651aaea4fd4d68ac46f2a` |

#### Оставшиеся WARN gate

Это 21 неблокирующий сигнал текущего прогона, а не прежние 65 FAIL. Они не скрыты и не объявлены устранёнными. Проявление фотографии - штатный выбранный moment; разный тон архивных и современных снимков соответствует разным примерам; повторяемая структура обложек помогает выбирать альбом. Фиксированная шапка сохраняет доступ к основному действию. Тексты обложек остаются частью демонстрационных объектов.

| Check | Место | Сигнал |
| --- | --- | --- |
| `scroll-reveal` | `section#details > div.wrap > div.detail-layout > figure.detail-photograph.develop` | starts an animation (1.6 s) the moment it is scrolled into view (an IntersectionObserver) on img (inside a dealt moment's section, [data-moment]: an enter moment is expected on every kind; its still is judged under reduced motion) |
| `no-visual` | `section#home "Онлайн-альбомы для близких."` | pictures, effects and mocks cover 25% of this section; a feature section needs a visual (about 25% or more) |
| `no-visual` | `section#albums "У хорошего бывают разные поводы"` | pictures, effects and mocks cover 24% of this section; a feature section needs a visual (about 25% or more) |
| `cta` | `section#process "Вы приносите воспоминания. Мы собираем а"` | a section over 1.5 screens long with no link or button in it |
| `copy-headline` | `h1#hero-title "Онлайн-альбомы для близких."` | "Онлайн-альбомы для близких.": no category known to check it against (pass --category, or write the <title> as "Name: what it is for whom") |
| `section-gaps` | `section#home / section#albums` | 154px between these sections, -50% against the median 311px of gaps at a change of ground |
| `section-gaps` | `section#albums / section#details` | uneven space at the edge of a band: 114px outside its edge, 220px inside it (the space on either side of a change of ground reads as one gap only when the two match) |
| `links` | `nav#site-navigation > a.button.button--small "Собрать альбом"` | "Собрать альбом" goes to #start, in the footer |
| `links` | `div.hero-text > div.hero-intro > div.button-row.btn-row > a.button.btn "Собрать альбом"` | "Собрать альбом" goes to #start, in the footer |
| `links` | `div.wrap > div.detail-layout > div.detail-copy > a.text-link.link "Рассказать свою историю"` | "Рассказать свою историю" goes to #start, in the footer |
| `photo-set` | `div.wrap.g2 > div.faq-layout > div.faq-intro > img "letters.webp"` | 9 photographs in more than one look: lightness from 0.36 to 0.82; saturation from 0.04 to 0.50; the odd one out is letters.webp |
| `nav-current` | `header.site-header.nav` | the nav stays on screen with 3 links to the page's sections, but never marks the one you are in (no link changes as the page scrolls) |
| `visual-caption` | `div.album-grid > article.album-card.album-card--travel > div.album-cover.cover-travel > span.cover-bottom "дороги, разговоры, долгие дни"` | a muted 13px line of 1 row sits 15px under the picture train.webp: it reads as a caption: "дороги, разговоры, долгие дни"; no caption or description under any image, render or visual (house rule) |
| `visual-caption` | `div.album-grid > article.album-card.album-card--family > div.album-cover.cover-family > span.cover-bottom "готовим, разговариваем, сохраняем"` | a muted 13px line of 1 row sits 15px under the picture recipe-grandmother.webp: it reads as a caption: "готовим, разговариваем, сохраняем"; no caption or description under any image, render or visual (house rule) |
| `visual-caption` | `div.album-grid > article.album-card.album-card--archive > div.album-cover.cover-archive > span.cover-bottom "узнавать близких заново"` | a muted 13px line of 1 row sits 15px under the picture wedding.webp: it reads as a caption: "узнавать близких заново"; no caption or description under any image, render or visual (house rule) |
| `skip-link` | `header.site-header.nav > div.wrap.header-inner > a.skip-link "К содержимому"` | the first Tab stop is "К содержимому", not a skip link: a keyboard user tabs through the whole nav on every visit |
| `action-repeat` | `nav#site-navigation > a.button.button--small:nth-of-type(4) "собрать альбом"` | "собрать альбом" shows 2 times on the first screen at 1440px (nav, hero): the nav's button and the hero's; nothing else on the screen may repeat it |
| `section-gaps` | `section#details / section#process` | uneven space at the edge of a band: 58px outside its edge, 93px inside it (the space on either side of a change of ground reads as one gap only when the two match) |
| `visual-caption` | `div.hero-text > div.memory-strip > figure.memory-frame.memory-frame--three > p.memory-label "Ещё одну историю, мам"` | a muted 14px line of 2 rows sits 18px under the picture first-steps-small.webp: it reads as a caption: "Ещё одну историю, мам"; no caption or description under any image, render or visual (house rule) |
| `visual-caption` | `div.hero-text > div.memory-strip > figure.memory-frame.memory-frame--four > p.memory-label "Хочется запомнить всё"` | a muted 14px line of 2 rows sits 18px under the picture seaside-small.webp: it reads as a caption: "Хочется запомнить всё"; no caption or description under any image, render or visual (house rule) |
| `empty-area` | `footer#start "Что хорошего сохраним?"` | 40% of the section is empty: 608px of empty rows between its content, 1% beside content that covers under half the container, in its 1544px of rows (WARN over 35%, FAIL over 50%) |

#### Предел полной универсальной проверки

Промежуточный полный consistency на пяти размерах дал 23 FAIL и 80 WARN. Это запуск до последних статических исправлений и оптимизации картинок. Найденные им отступы, пустые участки, размеры источников, выравнивание и выход содержимого albums исправлены; затем выполнены свежие targeted consistency, layout, gate и функциональные проверки выше. Полный consistency после этих изменений не повторялся и не объявляется PASS.

Два его сценария конфликтуют с контрактом этого прототипа:

1. `forms` требует endpoint или mailto от #album-brief. Здесь форма создаёт локальную заметку и TXT, что прямо подписано в интерфейсе; отправка данных не предусмотрена. Добавление фиктивной отправки изменило бы функцию. Штатный QA подтверждает отсутствие сетевой записи.
2. `section-height` / `T-grid-expanded` требует сохранения сетки из целых экранов при раскрытии всех ответов. Нативный FAQ увеличивает секцию по содержимому. Это сохраняет текст и предотвращает перекрытия. Раскрытие всех четырёх ответов, длинная заметка и ручное увеличение поля проверены отдельно. Реальный выход содержимого albums за собственную нижнюю границу к этому исключению не относится и исправлен.

Эта оценка подтверждена отдельным GPT-ревью по коду и протоколам, без повторного запуска браузера оценщиком. Она не превращает FAIL полного consistency в PASS и не подменяет свежий gate. Жёсткая геометрия каждого возможного открытого состояния не является обещанием этого адаптивного демо.

#### Воспроизведение

Из папки concepts/online-albums:

```powershell
node <локальный-skill>/scripts/copy-lint.mjs index.html --kind service
node <локальный-skill>/scripts/gate.mjs index.html
node <локальный-skill>/assets/layout/check.mjs --url index.html --sizes 1440x900,1024x768,820x1180,768x1024,390x844 --shots <локальные-снимки>
node <локальный-skill>/scripts/perf.mjs index.html --json <локальный-json>
```

Команда штатного QA и хеши его входов - в [RESULTS.md](RESULTS.md). Полные локальные gate/consistency/layout/perf JSON и снимки сохраняются вне публичного Git. Формы остаются демонстрациями без отправки, оплаты и серверного доступа. Домен и canonical URL не назначены. Новых внешних публикаций, push и веток нет; работа в site/unified-work.
