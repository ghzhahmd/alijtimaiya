import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_VOLUNTEER_CERTIFICATE_TEMPLATE,
  formatCertificateTemplateText,
  resolveVolunteerCertificateTemplate,
  sanitizeCertificateSignatureUrl,
} from './volunteerCertificateTemplate';

test('resolveVolunteerCertificateTemplate preserves custom texts and falls back cleanly on missing values', () => {
  const resolved = resolveVolunteerCertificateTemplate({
    certificate_title: 'شهادة تميّز في العمل المجتمعي',
    signer_name: 'أ. عبد الله الشامي',
    signer_title: 'رئيس مجلس الإدارة',
    signature_image_url: 'https://cdn.example.com/storage/v1/object/public/media/uploads/sig.png',
  });

  assert.equal(resolved.certificate_title, 'شهادة تميّز في العمل المجتمعي');
  assert.equal(resolved.signer_name, 'أ. عبد الله الشامي');
  assert.equal(resolved.signer_title, 'رئيس مجلس الإدارة');
  assert.equal(
    resolved.signature_image_url,
    'https://cdn.example.com/storage/v1/object/public/media/uploads/sig.png'
  );
  assert.equal(resolved.badge_label, DEFAULT_VOLUNTEER_CERTIFICATE_TEMPLATE.badge_label);
});

test('sanitizeCertificateSignatureUrl allows transparent PNG data URIs and safe HTTPS URLs while blocking javascript:', () => {
  assert.equal(sanitizeCertificateSignatureUrl('javascript:alert(1)'), '');
  assert.equal(
    sanitizeCertificateSignatureUrl('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII='),
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII='
  );
  assert.equal(sanitizeCertificateSignatureUrl('/assets/signature.png'), '/assets/signature.png');
  assert.equal(
    sanitizeCertificateSignatureUrl('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
    'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg"></svg>'
  );
  assert.equal(
    sanitizeCertificateSignatureUrl('data:image/svg+xml;utf8,<svg onload="alert(1)"><script>x</script></svg>'),
    ''
  );
});

test('formatCertificateTemplateText substitutes {platform} placeholder cleanly', () => {
  assert.equal(
    formatCertificateTemplateText('تشهد {platform} بمشاركة المتطوع', 'منصة الاجتماعية'),
    'تشهد منصة الاجتماعية بمشاركة المتطوع'
  );
});
