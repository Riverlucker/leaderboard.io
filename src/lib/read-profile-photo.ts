export async function readProfilePhoto(file: File): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 8 * 1024 * 1024) throw new Error("Bitte ein JPG-, PNG- oder WebP-Foto bis 8 MB auswählen.")
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    await new Promise<void>((resolve, reject) => {image.onload = () => resolve(); image.onerror = () => reject(new Error("Foto konnte nicht gelesen werden.")); image.src = url})
    const canvas = document.createElement("canvas"), scale = Math.min(1, 512 / Math.max(image.width, image.height))
    canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale))
    const context = canvas.getContext("2d")
    if (!context) throw new Error("Bildverarbeitung nicht verfügbar.")
    context.fillStyle = "#ffffff"; context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL("image/jpeg", 0.8)
  } finally { URL.revokeObjectURL(url) }
}
