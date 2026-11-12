# Первый запуск CherryPlay

Инструкция для первого запуска из чистого клона репозитория на Windows PowerShell. Для JavaScript-пакетов нужен Node.js и npm; backend требует .NET 9 SDK. Node.js, npm и .NET устанавливаются отдельно и не устанавливаются командами ниже.

## Установка зависимостей

Запускайте команды из корня репозитория:

```powershell
npm --prefix eslint-config-cherryplay ci
npm --prefix CherryPlayComponents ci
npm --prefix CherryPlayList ci
npm --prefix CherryPlayWeb ci
```

Каждый пакет использует свой `package-lock.json`; `npm ci` ставит версии из lock-файла и не обновляет его. Общая конфигурация ESLint устанавливается первой, потому что остальные пакеты подключают её как локальную зависимость. Пакет `CherryPlayList` также подключает `CherryPlayComponents` по локальному пути; отдельная ручная установка внутри `node_modules` не требуется.

Если при установке Windows сообщает `EPERM` или `EBUSY`, закройте запущенные процессы Node.js/Electron и редакторы, которые могут блокировать `node_modules`, затем повторите команды для пакета с ошибкой. Не удаляйте lock-файлы.

## Запуск desktop-приложения

```powershell
npm --prefix CherryPlayList run dev
```

Команда запускает Vite, собирает Electron preload/main и открывает CherryPashkaParty. По умолчанию Vite использует порт 5173. Если он занят, выберите свободный порт:

```powershell
$env:VITE_PORT = '5177'
npm --prefix CherryPlayList run dev
```

Чтобы запустить снова на стандартном порту в той же PowerShell-сессии:

```powershell
Remove-Item Env:VITE_PORT
```

Для сбора production renderer и Electron-кода:

```powershell
npm --prefix CherryPlayList run build:electron
```

## Другие пакеты

Веб-клиент:

```powershell
npm --prefix CherryPlayWeb run dev
```

Библиотека компонентов:

```powershell
npm --prefix CherryPlayComponents run build
```

Локальный backend требует запущенную PostgreSQL либо подготовленный in-memory профиль. Его настройка описана в [DEV_SETUP.md](DEV_SETUP.md).

## Проверка установленного окружения

```powershell
node --version
npm --version
dotnet --version
npm --prefix CherryPlayList ls --depth=0
```

Ожидается Node.js LTS и .NET SDK 9.0 или новее. Desktop использует npm-зависимости CherryPlayList, CherryPlayComponents и общей конфигурации ESLint; web-пакет нужен только для запуска веб-клиента.
