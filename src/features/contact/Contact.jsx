import { useState } from 'react';
import { FiMail, FiPhone, FiMapPin, FiSend, FiClock } from 'react-icons/fi';
import toast from 'react-hot-toast';
import AnimatedSection from '@shared/components/AnimatedSection';
import { firestoreService } from '@core/firebase/firestore';
import { useI18nStore } from '@core/i18n/useI18nStore';

export default function Contact() {
  const t = useI18nStore((s) => s.t);
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim() || form.message.trim().length < 5) {
      toast.error(t('contact.validationError'));
      return;
    }

    setLoading(true);
    try {
      await firestoreService.add('messages', {
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        subject: form.subject.trim() || 'General Inquiry',
        message: form.message.trim(),
        read: false,
      });
      toast.success(t('contact.sentSuccess'));
      setForm({ name: '', email: '', subject: '', message: '' });
    } catch (err) {
      toast.error(err.message || 'Failed to send message');
    } finally {
      setLoading(false);
    }
  };

  const infoCards = [
    { id: 'email', icon: FiMail, label: t('contact.info.email'), value: 'hello@sonnytravel.com', sub: t('contact.info.emailSub') },
    { id: 'phone', icon: FiPhone, label: t('contact.info.phone'), value: '+1 (555) 123-4567', sub: t('contact.info.phoneSub') },
    { id: 'office', icon: FiMapPin, label: t('contact.info.office'), value: t('contact.info.officeVal'), sub: t('contact.info.officeSub') },
    { id: 'hours', icon: FiClock, label: t('contact.info.hours'), value: t('contact.info.hoursVal'), sub: t('contact.info.hoursSub') },
  ];

  return (
    <div className="min-h-screen pt-28 pb-20 px-4">
      <div className="max-w-6xl mx-auto">
        <AnimatedSection className="text-center mb-16">
          <span className="text-brand text-xs font-semibold uppercase tracking-[0.22em]">
            {t('contact.badge')}
          </span>
          <h1 className="text-4xl md:text-6xl font-display font-bold text-ink mt-3 mb-4">
            {t('contact.title')}{' '}
            <span className="italic font-medium text-gradient">{t('contact.titleHighlight')}</span>
          </h1>
          <p className="text-ink-muted text-base md:text-lg max-w-xl mx-auto">
            {t('contact.subtitle')}
          </p>
        </AnimatedSection>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="space-y-4">
            {infoCards.map((item, i) => (
              <AnimatedSection key={item.id} delay={i * 0.06} variant="fadeLeft">
                <div className="editorial-card rounded-2xl p-5 flex items-start gap-4">
                  <div className="w-11 h-11 rounded-xl bg-brand-soft flex items-center justify-center shrink-0">
                    <item.icon className="w-5 h-5 text-brand" />
                  </div>
                  <div>
                    <p className="text-[11px] text-ink-muted uppercase tracking-wider font-semibold">
                      {item.label}
                    </p>
                    <p className="text-ink font-semibold text-sm">{item.value}</p>
                    <p className="text-xs text-ink-muted">{item.sub}</p>
                  </div>
                </div>
              </AnimatedSection>
            ))}
          </div>

          <div className="lg:col-span-2">
            <AnimatedSection delay={0.12}>
              <form onSubmit={handleSubmit} className="editorial-card rounded-3xl p-8 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div>
                    <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-[0.14em] mb-2 block">
                      {t('contact.name')}
                    </label>
                    <input
                      type="text"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      required
                      placeholder={t('contact.namePlaceholder')}
                      className="w-full editorial-input rounded-xl px-4 py-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-[0.14em] mb-2 block">
                      {t('contact.email')}
                    </label>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      required
                      placeholder={t('contact.emailPlaceholder')}
                      className="w-full editorial-input rounded-xl px-4 py-3 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-[0.14em] mb-2 block">
                    {t('contact.subject')}
                  </label>
                  <input
                    type="text"
                    value={form.subject}
                    onChange={(e) => setForm({ ...form, subject: e.target.value })}
                    required
                    placeholder={t('contact.subjectPlaceholder')}
                    className="w-full editorial-input rounded-xl px-4 py-3 text-sm"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-ink-muted uppercase tracking-[0.14em] mb-2 block">
                    {t('contact.message')}
                  </label>
                  <textarea
                    value={form.message}
                    onChange={(e) => setForm({ ...form, message: e.target.value })}
                    required
                    minLength={5}
                    maxLength={3000}
                    placeholder={t('contact.messagePlaceholder')}
                    rows={5}
                    className="w-full editorial-input rounded-xl px-4 py-3 text-sm resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="btn-premium px-8 py-3.5 rounded-full font-semibold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  <FiSend />
                  {loading ? t('contact.sending') : t('contact.send')}
                </button>
              </form>
            </AnimatedSection>
          </div>
        </div>
      </div>
    </div>
  );
}
