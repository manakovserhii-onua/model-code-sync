# Випадки експерименту

Кожен випадок: `change.patch` – зміна одного артефакту відносно v1.0 (її отримує LLM у вигляді поточного стану файлів, без самого патча); `solution.patch` – еталонне оновлення іншого артефакту; `case.json` – опис і очікувані розбіжності (`expected`), які мають зникнути.
Для кожного випадку перевірено: після зміни код і моделі валідні (tsc, тести, Structurizr, PlantUML) і мають розбіжності (нейтральні – жодної); після еталонного оновлення розбіжностей 0, артефакти валідні.

| № | Змінено | Оновити | Рівень | Тип зміни | Зміна | Очікуваних розбіжностей |
|---|---|---|---|---|---|---|
| C01 | код | моделі | Container | змінено протокол | Листи надсилаються через HTTPS API поштового сервісу замість SMTP | 4 |
| C02 | код | моделі | Container | додано зовнішню систему й залежність | Експорт записів на дисципліни до LMS Moodle | 6 |
| C03 | моделі | код | Container | вилучено залежність | ReminderScheduler бере активні періоди із selection-service, а не з catalog-service | 2 |
| C04 | моделі | код | Component | компонент перенесено в інший контейнер | RoleRegistry перенесено з gateway до catalog-service | 6 |
| K01 | код | моделі | Class | атрибут додано | Student.studyForm : StudyForm | 1 |
| K02 | код | моделі | Class | змінено тип атрибута | StudyGroup.number : string → number | 1 |
| K03 | код | моделі | Class | клас перейменовано | StudyGroup → ElectiveGroup | 6 |
| K04 | код | моделі | Class | змінено кратність | Teacher 1 – * ElectiveDiscipline → * – * | 1 |
| K05 | код | моделі | Class | асоціацію додано | Notification * – 0..1 ElectiveDiscipline | 1 |
| K06 | код | моделі | Class | змінено узагальнення | Абстрактний клас Employee між User і Teacher | 4 |
| K07 | моделі | код | Class | атрибут вилучено | Teacher.position | 1 |
| K08 | моделі | код | Class | змінено тип атрибута | Student.averageGrade : number → number [0..1] | 1 |
| K09 | моделі | код | Class | атрибут перейменовано | Discipline.ectsCredits → credits | 2 |
| K10 | моделі | код | Class | змінено кратність | DisciplineCatalog 1 – 1 SelectionPeriod → 1 – * | 1 |
| K11 | моделі | код | Class | асоціацію вилучено | ElectiveDiscipline * – * EducationalProgram | 1 |
| K12 | моделі | код | Class | змінено вид зв'язку | Композиція DisciplineCatalog – ElectiveDiscipline → асоціація | 1 |
| N01 | код | моделі | Neutral | нейтральна зміна | Рефакторинг тіла ResultsCalculator.calculate | 0 |
| N02 | код | моделі | Neutral | нейтральна зміна | Коментарі й форматування CatalogService | 0 |
| N03 | код | моделі | Neutral | нейтральна зміна | Інший текст SQL-запиту в SelectionRepository | 0 |
| N04 | моделі | код | Neutral | нейтральна зміна | Нові описи елементів у workspace.dsl | 0 |
| N05 | моделі | код | Neutral | нейтральна зміна | Порядок класів і оформлення в domain.puml | 0 |
| N06 | моделі | код | Neutral | нейтральна зміна | Нове представлення й autoLayout у workspace.dsl | 0 |
| P01 | код | моделі | Component | компонент перейменовано | CreditNormChecker → CreditLimitValidator | 4 |
| P02 | код | моделі | Component | компонент додано | ElectiveValidator у catalog-service | 2 |
| P03 | моделі | код | Component | компонент вилучено | StatisticsService об'єднано з SelectionService | 4 |
| P04 | моделі | код | Component | компонент перейменовано | MailSender → EmailGateway | 6 |
| S01 | код | моделі | Compound | складена зміна | Черга очікування (атрибут, компонент, залежності) | 4 |
| S02 | код | моделі | Compound | складена зміна | Багатомовність повідомлень (атрибути, компонент, залежність) | 5 |
| S03 | моделі | код | Compound | складена зміна | Підпис ІНП через «Дія.Підпис» (зовнішня система, компонент, залежності, атрибут) | 6 |
| S04 | моделі | код | Compound | складена зміна | plan-service вилучено, компоненти перенесено до selection-service | 21 |
