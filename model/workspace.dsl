/*
 * Модель C4 підсистеми вибору вибіркових дисциплін «Електронного деканату» (v1.0).
 * Відповідність коду: контейнер = сервіс у compose.yml або тека frontends/<ім'я>;
 * компонент = клас у <контейнер>/src/<Клас>.ts; зовнішня система = змінна EXT_<ID>_URL (ідентифікатор елемента = id).
 */
workspace "Електронний деканат" "Підсистема вибору вибіркових дисциплін" {

    model {
        student = person "Студент" "Обирає дисципліни, підписує ІНП"
        guarantor = person "Гарант освітньої програми" "Формує каталог дисциплін"
        academicOffice = person "Працівник навчального відділу" "Погоджує каталог"
        deanOffice = person "Працівник деканату" "Встановлює період вибору, переглядає статистику, формує ІНП"
        dean = person "Декан" "Затверджує ІНП"
        teacher = person "Викладач" "Переглядає списки груп"
        admin = person "Адміністратор системи" "Керує ролями й нормами кредитів"

        idp = softwareSystem "Корпоративний сервіс автентифікації" "Облікові записи університету" "External"
        contingent = softwareSystem "База контингенту" "Студенти, освітні програми, середні бали" "External"
        schedule = softwareSystem "Система складання розкладу" "Приймає результати вибору" "External"
        mail = softwareSystem "Поштовий сервер" "Пошта університету" "External"

        electives = softwareSystem "Підсистема вибору вибіркових дисциплін" {
            shell = container "shell" "Оболонка мікрофронтендів: вхід, меню, маршрутизація між модулями" "TypeScript, Module Federation" "Web Browser"
            catalogMfe = container "catalog-mfe" "Формування, погодження й публікація каталогу" "TypeScript, Module Federation" "Web Browser"
            selectionMfe = container "selection-mfe" "Перегляд доступних дисциплін і вибір" "TypeScript, Module Federation" "Web Browser"
            plansMfe = container "plans-mfe" "Підписання й затвердження індивідуальних планів" "TypeScript, Module Federation" "Web Browser"
            edge = container "edge" "Віддача статичних ресурсів оболонки й мікрофронтендів" "Node.js" {
                staticServer = component "StaticServer" "Статичні ресурси /static/<застосунок>/..." "TypeScript"
            }
            gateway = container "gateway" "API-шлюз: автентифікація, маршрутизація, журнал змін, ролі" "Node.js, TypeScript" {
                authMiddleware = component "AuthMiddleware" "Перевірка токена корпоративного облікового запису" "TypeScript"
                apiRouter = component "ApiRouter" "Маршрутизація запитів API до сервісів" "TypeScript"
                auditLogger = component "AuditLogger" "Журнал змін вибору й рішень деканату" "TypeScript"
                roleRegistry = component "RoleRegistry" "Ролі користувачів" "TypeScript"
            }
            catalogService = container "catalog-service" "Каталог дисциплін, період вибору, норми кредитів" "Node.js, TypeScript" {
                catalogController = component "CatalogController" "HTTP-маршрути каталогу" "TypeScript"
                catalogLogic = component "CatalogService" "Життєвий цикл каталогу" "TypeScript"
                catalogRepository = component "CatalogRepository" "Доступ до даних каталогу" "TypeScript"
            }
            selectionService = container "selection-service" "Вибір дисциплін, норма кредитів, підсумки, статистика" "Node.js, TypeScript" {
                selectionController = component "SelectionController" "HTTP-маршрути вибору" "TypeScript"
                selectionLogic = component "SelectionService" "Подання й повторний вибір, підбиття підсумків" "TypeScript"
                statisticsService = component "StatisticsService" "Статистика вибору й списки груп" "TypeScript"
                creditNormChecker = component "CreditNormChecker" "Перевірка норми кредитів" "TypeScript"
                resultsCalculator = component "ResultsCalculator" "Скасування за мінімумом, відбір за середнім балом" "TypeScript"
                selectionRepository = component "SelectionRepository" "Доступ до записів на дисципліни" "TypeScript"
                catalogClient = component "CatalogClient" "Читання опублікованих каталогів" "TypeScript"
                notificationClient = component "NotificationClient" "Повідомлення про скасування" "TypeScript"
            }
            planService = container "plan-service" "Індивідуальні навчальні плани" "Node.js, TypeScript" {
                planController = component "PlanController" "HTTP-маршрути ІНП" "TypeScript"
                planLogic = component "PlanService" "Формування, підписання, затвердження ІНП" "TypeScript"
                planRepository = component "PlanRepository" "Доступ до даних ІНП" "TypeScript"
                planSelectionClient = component "SelectionClient" "Результати вибору студента" "TypeScript"
            }
            notificationService = container "notification-service" "Повідомлення й нагадування електронною поштою" "Node.js, TypeScript" {
                notificationController = component "NotificationController" "HTTP-маршрути повідомлень" "TypeScript"
                notificationLogic = component "NotificationService" "Тексти й надсилання повідомлень" "TypeScript"
                reminderScheduler = component "ReminderScheduler" "Нагадування за три дні до завершення вибору" "TypeScript"
                notificationRepository = component "NotificationRepository" "Доступ до повідомлень" "TypeScript"
                mailSender = component "MailSender" "Надсилання листів" "TypeScript"
            }
            integrationService = container "integration-service" "Імпорт контингенту й експорт до розкладу" "Node.js, TypeScript" {
                integrationController = component "IntegrationController" "HTTP-маршрути інтеграції" "TypeScript"
                contingentImporter = component "ContingentImporter" "Імпорт студентів і програм" "TypeScript"
                scheduleExporter = component "ScheduleExporter" "Експорт результатів вибору у CSV" "TypeScript"
                integrationRepository = component "IntegrationRepository" "Доступ до даних студентів і записів" "TypeScript"
            }
            db = container "db" "Дані підсистеми" "PostgreSQL 16" "Database"
        }

        # Люди
        student -> shell "Обирає дисципліни, підписує ІНП"
        guarantor -> shell "Формує каталог"
        academicOffice -> shell "Погоджує каталог"
        deanOffice -> shell "Керує вибором"
        dean -> shell "Затверджує ІНП"
        teacher -> shell "Переглядає списки груп"
        admin -> shell "Адмініструє"

        # Контейнери
        shell -> catalogMfe "Завантажує модуль" "Module Federation"
        shell -> selectionMfe "Завантажує модуль" "Module Federation"
        shell -> plansMfe "Завантажує модуль" "Module Federation"
        catalogMfe -> gateway "Викликає API" "HTTP/JSON"
        selectionMfe -> gateway "Викликає API" "HTTP/JSON"
        plansMfe -> gateway "Викликає API" "HTTP/JSON"

        # Компоненти (залежності між контейнерами виводяться з них)
        authMiddleware -> idp "Перевіряє токен" "HTTPS"
        apiRouter -> catalogService "Передає запити" "HTTP/JSON"
        apiRouter -> selectionService "Передає запити" "HTTP/JSON"
        apiRouter -> planService "Передає запити" "HTTP/JSON"
        apiRouter -> integrationService "Передає запити" "HTTP/JSON"
        auditLogger -> db "Записує журнал" "SQL"
        roleRegistry -> db "Читає й змінює ролі" "SQL"

        catalogController -> catalogLogic "Викликає"
        catalogLogic -> catalogRepository "Викликає"
        catalogRepository -> db "Читає й пише" "SQL"

        selectionController -> selectionLogic "Викликає"
        selectionController -> statisticsService "Викликає"
        selectionLogic -> selectionRepository "Викликає"
        selectionLogic -> catalogClient "Викликає"
        selectionLogic -> notificationClient "Викликає"
        selectionLogic -> creditNormChecker "Викликає"
        selectionLogic -> resultsCalculator "Викликає"
        statisticsService -> selectionRepository "Викликає"
        statisticsService -> catalogClient "Викликає"
        selectionRepository -> db "Читає й пише" "SQL"
        catalogClient -> catalogService "Читає опубліковані каталоги" "HTTP/JSON"
        notificationClient -> notificationService "Надсилає повідомлення про скасування" "HTTP/JSON"

        planController -> planLogic "Викликає"
        planLogic -> planRepository "Викликає"
        planLogic -> planSelectionClient "Викликає"
        planRepository -> db "Читає й пише" "SQL"
        planSelectionClient -> selectionService "Читає результати вибору" "HTTP/JSON"

        notificationController -> notificationLogic "Викликає"
        notificationLogic -> notificationRepository "Викликає"
        notificationLogic -> mailSender "Викликає"
        reminderScheduler -> notificationLogic "Викликає"
        reminderScheduler -> catalogService "Читає активні періоди" "HTTP/JSON"
        reminderScheduler -> selectionService "Читає студентів без вибору" "HTTP/JSON"
        notificationRepository -> db "Читає й пише" "SQL"
        mailSender -> mail "Надсилає листи" "SMTP"

        integrationController -> contingentImporter "Викликає"
        integrationController -> scheduleExporter "Викликає"
        contingentImporter -> integrationRepository "Викликає"
        contingentImporter -> contingent "Отримує контингент" "HTTPS"
        scheduleExporter -> integrationRepository "Викликає"
        scheduleExporter -> schedule "Передає результати вибору" "HTTPS"
        integrationRepository -> db "Читає й пише" "SQL"
    }

    views {
        systemContext electives "Context" {
            include *
            autoLayout lr
        }
        container electives "Containers" {
            include *
            autoLayout lr
        }
        component gateway "Gateway" {
            include *
            autoLayout lr
        }
        component catalogService "Catalog" {
            include *
            autoLayout lr
        }
        component selectionService "Selection" {
            include *
            autoLayout lr
        }
        component planService "Plans" {
            include *
            autoLayout lr
        }
        component notificationService "Notifications" {
            include *
            autoLayout lr
        }
        component integrationService "Integration" {
            include *
            autoLayout lr
        }
        styles {
            element "Person" {
                shape Person
            }
            element "Database" {
                shape Cylinder
            }
            element "Web Browser" {
                shape WebBrowser
            }
            element "External" {
                background #999999
            }
        }
    }
}
