/**
 * lib/services/image/metadata.ts
 *
 * Implements IMetadataExtractor — reads image dimensions, format,
 * file size, and EXIF data from the raw buffer without any network calls.
 *
 * Uses the 'sharp' library (bundled with most Next.js deployments)
 * for reliable cross-format metadata extraction.
 *
 * Fallback: if sharp is unavailable, a manual buffer parser handles
 * JPEG and PNG dimensions from their binary headers.
 */

import type { IMetadataExtractor } from '../../image-analysis/types';
import type { ImageInput, ImageMetadata, ExifData } from '../../types/domain';
import { toISODateString } from '../../types/domain';

export class BufferMetadataExtractor implements IMetadataExtractor {

  async extract(image: ImageInput): Promise<ImageMetadata> {
    // Try sharp first (available in Node.js server environments)
    try {
      const sharp = await import('sharp');
      return await this.extractWithSharp(sharp.default, image);
    } catch {
      // Fallback to manual buffer parsing
      return this.extractFromBuffer(image);
    }
  }

  // ─────────────────────────────────────────────────────────────
  // SHARP-BASED EXTRACTION
  // ─────────────────────────────────────────────────────────────

  private async extractWithSharp(
    sharp: typeof import('sharp'),
    image: ImageInput,
  ): Promise<ImageMetadata> {
    const metadata = await sharp(image.buffer).metadata();

    const exifData = metadata.exif ? this.parseExifBuffer(metadata.exif) : undefined;

    return {
      width:      metadata.width  ?? 0,
      height:     metadata.height ?? 0,
      format:     image.format,
      sizeBytes:  image.sizeBytes,
      hasExif:    !!metadata.exif,
      exifData,
      colorSpace: metadata.space,
      hasAlpha:   metadata.hasAlpha,
    };
  }

  // ─────────────────────────────────────────────────────────────
  // MANUAL BUFFER PARSING (fallback)
  // ─────────────────────────────────────────────────────────────

  private extractFromBuffer(image: ImageInput): ImageMetadata {
    let widthPx  = 0;
    let heightPx = 0;

    try {
      if (image.format === 'jpeg') {
        ({ widthPx, heightPx } = this.parseJpegDimensions(image.buffer));
      } else if (image.format === 'png') {
        ({ widthPx, heightPx } = this.parsePngDimensions(image.buffer));
      } else if (image.format === 'webp') {
        ({ widthPx, heightPx } = this.parseWebpDimensions(image.buffer));
      }
    } catch {
      // Dimensions remain 0 — validated upstream
    }

    return {
      width:     widthPx,
      height:    heightPx,
      format:    image.format,
      sizeBytes: image.sizeBytes,
      hasExif:   false,
    };
  }

  /**
   * JPEG: scan for SOF0/SOF2 marker (0xFF 0xC0 or 0xFF 0xC2)
   * which contains height (2 bytes) and width (2 bytes) at offsets +5 and +7.
   */
  private parseJpegDimensions(buf: Buffer): { widthPx: number; heightPx: number } {
    let offset = 2; // skip initial FFD8 SOI marker
    while (offset < buf.length - 8) {
      if (buf[offset] !== 0xFF) break;
      const marker = buf[offset + 1]!;
      const segLen  = buf.readUInt16BE(offset + 2);
      if (marker === 0xC0 || marker === 0xC2) {
        const heightPx = buf.readUInt16BE(offset + 5);
        const widthPx  = buf.readUInt16BE(offset + 7);
        return { widthPx, heightPx };
      }
      offset += 2 + segLen;
    }
    return { widthPx: 0, heightPx: 0 };
  }

  /**
   * PNG: IHDR chunk starts at byte 8.
   * Width at offset 16 (4 bytes BE), height at offset 20 (4 bytes BE).
   */
  private parsePngDimensions(buf: Buffer): { widthPx: number; heightPx: number } {
    if (buf.length < 24) return { widthPx: 0, heightPx: 0 };
    return {
      widthPx:  buf.readUInt32BE(16),
      heightPx: buf.readUInt32BE(20),
    };
  }

  /**
   * WebP: VP8 chunk at offset 12.
   * Width  = (bytes[26–27] as LE uint14) + 1
   * Height = (bytes[28–29] as LE uint14) + 1
   */
  private parseWebpDimensions(buf: Buffer): { widthPx: number; heightPx: number } {
    if (buf.length < 30) return { widthPx: 0, heightPx: 0 };
    // Check for VP8 (lossy) signature
    const chunkId = buf.toString('ascii', 12, 16);
    if (chunkId === 'VP8 ') {
      const widthPx  = (buf.readUInt16LE(26) & 0x3FFF) + 1;
      const heightPx = (buf.readUInt16LE(28) & 0x3FFF) + 1;
      return { widthPx, heightPx };
    }
    return { widthPx: 0, heightPx: 0 };
  }

  // ─────────────────────────────────────────────────────────────
  // EXIF PARSING (minimal — full EXIF library added separately)
  // ─────────────────────────────────────────────────────────────

  /**
   * Extracts a minimal subset of EXIF tags from the raw EXIF buffer.
   * This covers the most forensically significant fields.
   * A full EXIF parser (exifr, piexifjs) can replace this later.
   */
  private parseExifBuffer(exifBuf: Buffer): ExifData | undefined {
    try {
      // Check for Exif header
      if (exifBuf.toString('ascii', 0, 4) !== 'Exif') return undefined;

      // Determine byte order (little-endian 'II' or big-endian 'MM')
      const byteOrder = exifBuf.toString('ascii', 6, 8);
      const isLE = byteOrder === 'II';
      const read16 = (off: number) => isLE
        ? exifBuf.readUInt16LE(off)
        : exifBuf.readUInt16BE(off);
      const read32 = (off: number) => isLE
        ? exifBuf.readUInt32LE(off)
        : exifBuf.readUInt32BE(off);

      const ifdOffset = 6 + read32(10);
      const tagCount  = read16(ifdOffset);

      const exifData: Partial<ExifData> = {};

      for (let i = 0; i < tagCount; i++) {
        const tagOffset = ifdOffset + 2 + i * 12;
        if (tagOffset + 12 > exifBuf.length) break;

        const tag    = read16(tagOffset);
        const type   = read16(tagOffset + 2);
        const offset = tagOffset + 8;

        switch (tag) {
          case 0x010F: // Make
            exifData.make = this.readExifString(exifBuf, read32(offset) + 6, 32);
            break;
          case 0x0110: // Model
            exifData.model = this.readExifString(exifBuf, read32(offset) + 6, 32);
            break;
          case 0x0131: // Software
            exifData.software = this.readExifString(exifBuf, read32(offset) + 6, 64);
            break;
          case 0x9003: { // DateTimeOriginal
            const dateStr = this.readExifString(exifBuf, read32(offset) + 6, 20);
            if (dateStr) {
              try {
                exifData.dateTaken = toISODateString(this.parseExifDate(dateStr));
              } catch { /* skip invalid dates */ }
            }
            break;
          }
          case 0x013B: // Artist
            break; // skip for now
        }
      }

      return Object.keys(exifData).length > 0 ? exifData as ExifData : undefined;
    } catch {
      return undefined;
    }
  }

  private readExifString(buf: Buffer, offset: number, maxLen: number): string | undefined {
    try {
      const end = Math.min(offset + maxLen, buf.length);
      const str = buf.toString('ascii', offset, end).replace(/\0.*$/, '').trim();
      return str.length > 0 ? str : undefined;
    } catch {
      return undefined;
    }
  }

  /** Converts EXIF date "YYYY:MM:DD HH:MM:SS" to ISO-8601 */
  private parseExifDate(exifDate: string): string {
    // "2024:03:15 14:23:01" → "2024-03-15T14:23:01Z"
    return exifDate
      .replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3')
      .replace(' ', 'T') + 'Z';
  }
}
