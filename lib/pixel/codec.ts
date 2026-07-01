// 浏览器端图像编解码:用 Canvas 把上传文件解码为 RgbaImage,把结果编码为 PNG Blob。
// 仅在客户端调用(依赖 document/Canvas)。
import { RgbaImage } from './image'

/**
 * 解码任意浏览器支持的图片(PNG/JPEG/WebP/GIF/BMP…)为直通 alpha 的 RGBA。
 * 说明:Canvas 对半透明像素存在预乘往返的 ±1 误差;但本流程首步即按阈值二值化 alpha,
 * 实际保留下来的都是不透明(255)或全透明(0)像素,RGB 精确无损。
 */
export async function decodeImageFile(blob: Blob): Promise<RgbaImage> {
  const bitmap = await createImageBitmap(blob)
  const width = bitmap.width
  const height = bitmap.height

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('无法创建 Canvas 2D 上下文')
  ctx.clearRect(0, 0, width, height)
  ctx.drawImage(bitmap, 0, 0)
  if (typeof bitmap.close === 'function') bitmap.close()

  const imageData = ctx.getImageData(0, 0, width, height)
  return new RgbaImage(width, height, new Uint8Array(imageData.data))
}

/** 把 RgbaImage 编码为 PNG Blob。输出像素 alpha 均为 0 或 255,往返无损。 */
export async function encodePngBlob(image: RgbaImage): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建 Canvas 2D 上下文')

  const clamped = new Uint8ClampedArray(image.width * image.height * 4)
  clamped.set(image.data)
  const imgData = new ImageData(clamped, image.width, image.height)
  ctx.putImageData(imgData, 0, 0)

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b)
      else reject(new Error('png encode failed'))
    }, 'image/png')
  })
}
