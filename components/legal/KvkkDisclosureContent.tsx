import Link from "next/link";
import {
  LEGAL_ENTITY,
  LEGAL_OPERATIONAL_ADDRESS,
  PRIVACY_EMAIL,
  PRIVACY_PATH,
} from "@/lib/legal/constants";

/**
 * Turkish KVKK regional module — supplements the global Privacy Policy.
 * Not a standalone privacy framework.
 */
export function KvkkDisclosureContent() {
  return (
    <article className="lg-doc">
      <p className="lg-lead">
        Bu sayfa, {LEGAL_ENTITY} (&quot;Veri Sorumlusu&quot;) için 6698 sayılı Kişisel
        Verilerin Korunması Kanunu (&quot;KVKK&quot;) kapsamında hazırlanmış{" "}
        <strong>bölgesel bir bilgilendirme modülüdür</strong>. Küresel gizlilik
        çerçevesi İngilizce birincil{" "}
        <Link href={PRIVACY_PATH}>
          Privacy Policy
        </Link>{" "}
        metnindedir; KVKK bu metnin yerini almaz.
      </p>

      <section id="sorumlu">
        <h2>1. Veri Sorumlusu</h2>
        <p>
          {LEGAL_ENTITY} · {LEGAL_OPERATIONAL_ADDRESS}
          <br />
          İletişim: {PRIVACY_EMAIL}
          <br />
          Tescilli unvan / MERSİS / VERBİS bilgileri avukat onayına tabidir.
        </p>
      </section>

      <section id="veriler">
        <h2>2. İşlenen Kişisel Veriler</h2>
        <ul>
          <li>Kimlik ve iletişim: ad, e-posta, doğum tarihi (16+ doğrulama)</li>
          <li>Profil: boy, kilo, cinsiyet, deneyim, ülke/bölge, hedefler</li>
          <li>
            Sağlık/fitness: adım, antrenman, beslenme/su kayıtları, AI sohbet,
            isteğe bağlı fotoğraf analizi (açık rıza)
          </li>
          <li>İşlem güvenliği: IP, oturum, cihaz bilgisi</li>
          <li>
            Ödeme: abonelik durumu ve fatura e-postası (tam kart verisi Creem&apos;de;
            Creem işlemde bağımsız kontrolör olarak hareket edebilir)
          </li>
        </ul>
      </section>

      <section id="amaç">
        <h2>3. İşleme Amaçları</h2>
        <p>
          Uygulama hizmetinin sunulması, AI koçluk, analitik, güvenlik, yasal
          yükümlülükler ve (ayrı onayınız halinde) pazarlama iletişimi.
        </p>
      </section>

      <section id="hukuki">
        <h2>4. Hukuki Sebepler</h2>
        <p>
          KVKK m.5/2 (sözleşme, hukuki yükümlülük, meşru menfaat) ve m.6 (açık
          rıza — özel nitelikli sağlık verisi ve AI/fotoğraf işleme).
        </p>
      </section>

      <section id="aktarim">
        <h2>5. Aktarım</h2>
        <p>
          Veriler Supabase, Vercel, Anthropic, Google Gemini, Sentry, Creem,
          Upstash, Firebase/Web Push ve benzeri alt işleyicilere aktarılabilir.
          Yurt dışı aktarımda KVKK m.9 ve uygulanabilir güvenceler değerlendirilir.
          Sohbet metinleri Aralık 2026’ya kadar DeepSeek (Çin) tarafından da işlenmiştir.
        </p>
      </section>

      <section id="haklar">
        <h2>6. Haklarınız (KVKK m.11)</h2>
        <ul>
          <li>Verilerinizin işlenip işlenmediğini öğrenme</li>
          <li>Bilgi talep etme, düzeltme, silme</li>
          <li>Veri taşınabilirliği (Ayarlar → güvenlik/export yolları)</li>
          <li>İtiraz ve zararın giderilmesini talep etme</li>
        </ul>
        <p>
          Başvuru: {PRIVACY_EMAIL} — en geç 30 gün içinde yanıt.
        </p>
      </section>

      <section id="saklama">
        <h2>7. Saklama Süreleri</h2>
        <p>
          Detaylı süreler için{" "}
          <Link href={PRIVACY_PATH}>
            Privacy Policy
          </Link>{" "}
          ve dahili retention policy dokümanına bakınız.
        </p>
      </section>

      <section id="yas">
        <h2>8. Yaş</h2>
        <p>
          Hizmet 16 yaş altındaki kişilere kapalıdır. 16–17 yaşındaki kullanıcılar
          reşit olmayabilir; veli/vasi onayı temsil edilebilir.
        </p>
      </section>
    </article>
  );
}
