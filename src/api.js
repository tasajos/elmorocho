// Llamadas a la API. La sesión viaja en una cookie que el navegador envía solo.
async function pedir(metodo, ruta, cuerpo) {
  let res
  try {
    res = await fetch(`/api${ruta}`, {
      method: metodo,
      credentials: 'same-origin',
      headers: cuerpo ? { 'Content-Type': 'application/json' } : undefined,
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    })
  } catch {
    throw Object.assign(new Error('Sin conexión con el servidor. Revisa tu internet e intenta de nuevo.'), { status: 0 })
  }
  const datos = await res.json().catch(() => null)
  if (!res.ok) throw Object.assign(new Error(datos?.error || 'El servidor no respondió bien. Intenta de nuevo.'), { status: res.status })
  return datos
}

export const api = {
  get: (ruta) => pedir('GET', ruta),
  post: (ruta, cuerpo = {}) => pedir('POST', ruta, cuerpo),
}
