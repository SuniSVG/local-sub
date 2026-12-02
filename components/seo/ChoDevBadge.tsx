/**
 * Badge "Featured on Chợ Dev" (mã nhúng chính thức từ chodev.pro).
 * Viết dưới dạng React: thuộc tính iframe được đổi sang camelCase
 * (frameBorder, allowTransparency) để tránh cảnh báo khi hydrate.
 */
export default function ChoDevBadge() {
  return (
    <iframe
      src="https://chodev.pro/embed/badge/reuppuer?theme=dark"
      width={250}
      height={54}
      frameBorder={0}
      scrolling="no"
      allowTransparency={true}
      style={{
        border: 'none',
        overflow: 'hidden',
        borderRadius: 14,
        background: 'transparent',
      }}
      title="Featured on Chợ Dev"
    >
      <a href="https://chodev.pro/p/reuppuer" target="_blank" rel="noopener">
        Featured on Chợ Dev
      </a>
    </iframe>
  );
}
