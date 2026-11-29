# Установка на сервер федерации

Это статическое приложение. Ему не нужны PHP, Node.js, база данных или права на запись.

## 1. Куда положить

Распакуйте папку `team-passport` в корень сайта так, чтобы открывался адрес:

```text
https://perm-volley.ru/team-passport/
```

Внутри должны оказаться:

```text
team-passport/
  index.html
  css/
  js/
  vendor/
  assets/
```

Если папка уже существует, замените её содержимое. Не загружайте вложенную `team-passport/team-passport/`.

## 2. Что не нужно загружать

`server.py` и `.bat` — только для локального запуска, на сервере они не используются. В архиве их нет.

## 3. Проверка

Откройте `https://perm-volley.ru/team-passport/` — должен открыться интерфейс приложения.

Проверьте, что сервер отдаёт правильные типы файлов:

- `.woff2` — `font/woff2`;
- `.js` — `application/javascript` или `text/javascript`;
- `.css` — `text/css`.

## 4. Плагин WordPress

Установите `team-passport-wordpress-plugin.zip` через **Плагины → Добавить новый → Загрузить плагин** и активируйте.

Плагин по умолчанию ведёт на GitHub Pages:

```text
https://nkchrt.github.io/team-passport/
```

Если приложение открывается с этого сервера, добавьте в дочернюю тему:

```php
add_filter('team_passport_app_url', function () {
    return 'https://perm-volley.ru/team-passport/';
});
```

Фото и логотип всё равно идут через прокси плагина на `perm-volley.ru`.

## 5. Если адрес другой

Добавьте в дочернюю тему или в небольшой site-plugin:

```php
add_filter('team_passport_app_url', function () {
    return 'https://perm-volley.ru/passport/';
});
```

## Ограничения данных

Со страницы федерации передаются команда, сезон, ФИО, даты рождения, фото и логотип из «Изображения записи». Номера, амплуа, капитан/либеро, тренер и представитель на странице не опубликованы — их заполняют в приложении.
