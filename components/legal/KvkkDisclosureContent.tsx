import Link from "next/link";
import {
  DELETE_ACCOUNT_PATH,
  LEGAL_ENTITY,
  LEGAL_OPERATIONAL_ADDRESS,
  PRIVACY_EMAIL,
  PRIVACY_PATH,
} from "@/lib/legal/constants";

/**
 * Notice under Article 10 of the Turkish data protection law (KVKK). It only
 * informs: consent is asked for separately, inside the app. Recipients are given
 * as groups with a purpose, as Article 5(1)(ı) of the notice communiqué asks.
 */
export function KvkkDisclosureContent() {
  return (
    <article className="prose prose-invert max-w-none prose-headings:scroll-mt-24 [&_li]:mb-2 [&_p]:mb-3 [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:ps-5">
      <p className="lead text-zinc-300">
        Bu metin, 6698 sayılı Kişisel Verilerin Korunması Kanunu&apos;nun (&quot;Kanun&quot;) 10.
        maddesi uyarınca sizi bilgilendirmek için hazırlanmıştır. Bir sözleşme veya onay metni
        değildir; açık rızanız gerektiğinde uygulama içinde ayrıca sorulur. Bütün ayrıntılar{" "}
        <Link href={PRIVACY_PATH} className="text-violet-300 underline">
          Gizlilik Politikası
        </Link>
        &apos;ndadır.
      </p>

      <section id="sorumlu" className="mb-10">
        <h2>1. Veri sorumlusu</h2>
        <p className="text-zinc-300">
          {LEGAL_ENTITY} · {LEGAL_OPERATIONAL_ADDRESS}
          <br />
          İletişim: {PRIVACY_EMAIL}
        </p>
      </section>

      <section id="veriler" className="mb-10">
        <h2>2. İşlenen veriler, amaçları ve hukuki sebepleri</h2>
        <ul className="text-zinc-300">
          <li>
            <strong>Kimlik, iletişim ve hesap</strong> (ad, e-posta, doğum tarihi, ülke, dil): hesabı
            açmak ve yürütmek. Hukuki sebep: sözleşmenin kurulması ve ifası (m. 5/2-c).
          </li>
          <li>
            <strong>Sağlık ve vücut verileri</strong> (boy, kilo, antrenman, öğün, su, adım, alerji,
            sakatlık, öğün ve vücut fotoğrafı, koç sohbetleri): yapay zekâ ile koçluk yapmak. Hukuki
            sebep: açık rızanız (m. 6/3-a).
          </li>
          <li>
            <strong>Satın alma bilgileri</strong> (plan, sipariş numarası, fatura e-postası): ücretli
            erişimi vermek ve kayıtları saklamak. Hukuki sebep: sözleşmenin ifası (m. 5/2-c) ve
            hukuki yükümlülük (m. 5/2-ç). Tam kart numaranız bize ulaşmaz.
          </li>
          <li>
            <strong>İşlem güvenliği</strong> (IP adresi, cihaz ve oturum bilgisi, hata kayıtları):
            hizmeti güvende ve çalışır tutmak. Hukuki sebep: meşru menfaat (m. 5/2-f).
          </li>
          <li>
            <strong>Bildirim ve isteğe bağlı çerez verileri</strong>: açtığınız bildirimleri göndermek
            ve kabul ettiğiniz ölçümleri yapmak. Hukuki sebep: açık rızanız (m. 5/1).
          </li>
        </ul>
      </section>

      <section id="yontem" className="mb-10">
        <h2>3. Toplama yöntemi</h2>
        <p className="text-zinc-300">
          Veriler, siteyi ve uygulamayı kullanırken elektronik ortamda toplanır: sizin yazdıklarınız ve
          yükledikleriniz, bağlarsanız telefonunuzun sağlık uygulamasındaki adımlar, Apple veya Google
          ile girişte gelen e-posta ve ödeme şirketinin bildirdiği plan durumu.
        </p>
      </section>

      <section id="aktarim" className="mb-10">
        <h2>4. Verilerin aktarıldığı alıcı grupları ve amaçları</h2>
        <ul className="text-zinc-300">
          <li>Barındırma, veritabanı ve dosya saklama şirketleri: hizmetin çalıştırılması</li>
          <li>Yapay zekâ şirketleri: koç cevaplarının ve fotoğraf analizlerinin üretilmesi</li>
          <li>Güvenlik ve hata izleme şirketleri: bot koruması ve arızaların giderilmesi</li>
          <li>Bildirim ve e-posta iletim şirketleri: bildirimlerin ve giriş kodlarının iletilmesi</li>
          <li>
            Satıcı ve ödeme şirketi (Creem), uygulama mağazaları ve satın alma doğrulama şirketi: ödemelerin
            yürütülmesi
          </li>
          <li>Yetkili kamu kurumları: kanunun gerektirdiği haller</li>
        </ul>
        <p className="text-zinc-300">
          Bu alıcıların bir kısmı yurt dışındadır: veritabanı Almanya&apos;da, yapay zekâ şirketleri
          Amerika Birleşik Devletleri&apos;ndedir. Yurt dışına aktarım Kanun&apos;un 9. maddesine tabidir. Koç
          sohbetlerinin metni Aralık 2026&apos;ya kadar Çin Halk Cumhuriyeti&apos;ndeki bir yapay zekâ
          şirketine de aktarılmıştır; bu sona ermiştir.
        </p>
      </section>

      <section id="saklama" className="mb-10">
        <h2>5. Saklama süreleri</h2>
        <p className="text-zinc-300">
          Hesap bilgileri hesabınız silinene kadar, sohbetler 24 ay, antrenman ve sağlık rakamları en
          fazla 36 ay, ödeme olayları en fazla 7 yıl saklanır. Hesabınızı{" "}
          <Link href={DELETE_ACCOUNT_PATH} className="text-violet-300 underline">
            istediğiniz zaman silebilirsiniz
          </Link>
          .
        </p>
      </section>

      <section id="haklar" className="mb-10">
        <h2>6. Haklarınız (m. 11)</h2>
        <ul className="text-zinc-300">
          <li>Kişisel verilerinizin işlenip işlenmediğini öğrenme</li>
          <li>İşlenmişse buna ilişkin bilgi isteme</li>
          <li>İşlenme amacını ve amacına uygun kullanılıp kullanılmadığını öğrenme</li>
          <li>Yurt içinde veya yurt dışında aktarıldığı üçüncü kişileri bilme</li>
          <li>Eksik veya yanlış işlenmişse düzeltilmesini isteme</li>
          <li>Kanun&apos;daki şartlarla silinmesini veya yok edilmesini isteme</li>
          <li>Düzeltme ve silmenin, verilerin aktarıldığı kişilere bildirilmesini isteme</li>
          <li>Yalnızca otomatik analizle aleyhinize çıkan bir sonuca itiraz etme</li>
          <li>Kanuna aykırı işleme nedeniyle uğradığınız zararın giderilmesini isteme</li>
        </ul>
        <p className="text-zinc-300">
          Başvurunuzu hesabınızdaki e-posta adresinden {PRIVACY_EMAIL} adresine gönderin. En geç 30 gün
          içinde ücretsiz cevap veririz. Cevabı yetersiz bulursanız Kişisel Verileri Koruma Kurulu&apos;na
          şikâyette bulunabilirsiniz. Açık rızanızı Ayarlar → Gizlilik ve güvenlik bölümünden geri
          çekebilirsiniz.
        </p>
      </section>

      <section id="yas" className="mb-10">
        <h2>7. Yaş</h2>
        <p className="text-zinc-300">
          Hizmet 16 yaşından küçüklere kapalıdır. 16 ve 17 yaşındakiler, bir ebeveyn veya vasinin
          bilgisi ve izniyle kullanabilir.
        </p>
      </section>
    </article>
  );
}
