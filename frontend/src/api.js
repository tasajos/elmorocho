// Llamadas a la API. La sesión viaja en una cookie que el navegador envía solo.
async function pedir(metodo, ruta, opciones = {}) {
  let res
  try {
    res = await fetch(`/api${ruta}`, { method: metodo, credentials: 'same-origin', ...opciones })
  } catch {
    throw Object.assign(new Error('Sin conexión con el servidor. Revisa tu internet e intenta de nuevo.'), { status: 0 })
  }
  const datos = await res.json().catch(() => null)
  if (!res.ok) throw Object.assign(new Error(datos?.error || 'El servidor no respondió bien. Intenta de nuevo.'), { status: res.status })
  return datos
}

export const api = {
  get: (ruta) => pedir('GET', ruta),
  post: (ruta, cuerpo = {}) => pedir('POST', ruta, { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }),
  // La cabecera propia le demuestra a la API que la foto sale de este sitio y no de un formulario ajeno.
  subirFoto(ruta, foto) {
    const form = new FormData()
    form.append('foto', foto, 'foto.jpg')
    return pedir('POST', ruta, { headers: { 'X-Requested-With': 'elmorocho' }, body: form })
  },
}

export const urlFoto = (id) => `/api/fotos/${id}`

// Antes de subirla, la foto se achica a 1600 px y se pasa a JPG: pesa poco aunque venga de un celular.
export async function prepararFoto(archivo) {
  const imagen = await createImageBitmap(archivo, { imageOrientation: 'from-image' }).catch(() => null)
  if (!imagen) throw new Error('Ese archivo no es una foto que se pueda abrir. Usa JPG o PNG.')
  const escala = Math.min(1, 1600 / Math.max(imagen.width, imagen.height))
  const lienzo = Object.assign(document.createElement('canvas'), { width: Math.round(imagen.width * escala), height: Math.round(imagen.height * escala) })
  lienzo.getContext('2d').drawImage(imagen, 0, 0, lienzo.width, lienzo.height)
  const blob = await new Promise((listo) => lienzo.toBlob(listo, 'image/jpeg', 0.85))
  if (!blob) throw new Error('No se pudo preparar la foto.')
  return blob
}
