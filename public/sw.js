// Service worker dos avisos de pendências. O servidor manda { titulo, corpo, url } (src/lib/push.ts).

const PADRAO = { titulo: "Pendências", corpo: "", url: "/pendencias" };

function lerAviso(data) {
  try {
    const { titulo, corpo, url } = data.json();
    return {
      titulo: titulo || PADRAO.titulo,
      corpo: corpo || PADRAO.corpo,
      url: url || PADRAO.url,
    };
  } catch {
    return PADRAO;
  }
}

self.addEventListener("push", (event) => {
  const { titulo, corpo, url } = lerAviso(event.data);
  event.waitUntil(self.registration.showNotification(titulo, { body: corpo, icon: "/icon-192.png", data: { url } }));
});

async function abrirApp(url) {
  const [janela] = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  if (!janela) return self.clients.openWindow(url);

  await janela.focus();
  // navigate() só funciona em janela controlada por este service worker; nas outras, fica o foco.
  await janela.navigate(url).catch(() => {});
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(abrirApp(event.notification.data?.url || PADRAO.url));
});
