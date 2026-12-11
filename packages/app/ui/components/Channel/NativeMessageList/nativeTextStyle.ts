import { TlonText, mobileTypeStyles } from '@tloncorp/ui';
import { getConfig } from 'tamagui';

export type TypeSize = keyof typeof mobileTypeStyles;

export type NativeTextStyle = {
  fontSize: number;
  lineHeight: number;
  letterSpacing: number;
  fontWeight: string;
  fontFamily: string | null;
  /** Taken off the top and bottom of the line box, as Text's `trimmed` does. */
  trimTop: number;
  trimBottom: number;
};

export function nativeTextStyle(size: TypeSize): NativeTextStyle {
  const style: (typeof mobileTypeStyles)[TypeSize] & { fontFamily?: string } =
    mobileTypeStyles[size];
  const trim = TlonText.trimSettings[size];
  const family = style.fontFamily
    ? getConfig().fonts[style.fontFamily.replace('$', '')]?.family
    : null;
  if (family != null && typeof family !== 'string') {
    throw new Error(`Font family for ${size} is not a plain name`);
  }
  return {
    fontSize: style.fontSize,
    lineHeight: style.lineHeight,
    letterSpacing: style.letterSpacing,
    fontWeight: 'fontWeight' in style ? style.fontWeight : '400',
    fontFamily: family ?? null,
    trimTop: -trim.marginTop,
    trimBottom: -trim.marginBottom,
  };
}
