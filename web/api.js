// Все обращения к серверу проходят здесь. Ответ с ошибкой отличаем от потери связи.
export async function request(resource, params = {}, payload) {
  const url = new URL('/api/v1/' + resource, location.origin);
  url.search = new URLSearchParams(params);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const options = {signal: controller.signal};
    if (payload !== undefined) {
      options.method = 'PUT';
      options.headers = {'Content-Type': 'application/json'};
      options.body = JSON.stringify(payload);
    }
    const response = await fetch(url, options);
    const data = await response.json();
    if (!response.ok) {
      const error = new Error(data.error || 'Сервер отклонил запрос.');
      error.code = response.status;
      throw error;
    }
    return data;
  } catch (error) {
    if (error.code >= 400) throw error;
    throw new Error('Нет ответа от сервера. Проверьте запуск журнала и повторите попытку.');
  } finally {
    clearTimeout(timer);
  }
}
