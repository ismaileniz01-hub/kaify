import type { FaultId, MoveId } from "./moves";
import type { Reason } from "./reasons";

type Words = {
  title: string; pick: string; intro: string[]; start: string; again: string; other_move: string; finish: string;
  loading: string; switch_camera: string; sound_on: string; sound_off: string; mine: string; no_permission: string;
  no_camera: string; load_failed: string; nobody: string; too_close: string; too_far: string; ready: string; begin: string;
  lost: string; right: string; unseen: string; not_counted: string; right_way: string; best: string;
  worst: string; drawing: string; result: string; nothing: string; none_counted: string; all_good: string; one_thing: string; score: string;
  unseen_count: string; refused_title: string; refused_note: string; times: string; reps: string; rep: string; blind: string; check: string; check_why: string; was_good: string; share: string;
  shared_note: string;
  moves: Record<MoveId, string>;
  place: Record<MoveId, string>;
  /** `name` for the list, `cue` is said: what to do, not what was wrong. `why` for the result. */
  faults: Record<FaultId, { name: string; cue: string; why: string }>;
  /** Said when nothing single stands out: how the movement goes. */
  paths: Record<MoveId, string>;
  feet_apart: { name: string; cue: string };
  wrong_path: string;
};

const tr: Words = {
  title: "Form kontrolü denemesi",
  pick: "Hangi hareketi yapacaksın?",
  intro: [
    "Telefonu bel hizasında bir yere daya, 2-3 metre uzaklaş.",
    "Her tekrardan sonra doğru olup olmadığını söylerim. Göremediğimi de söylerim.",
    "Görüntün kaydedilmez ve telefonundan çıkmaz.",
    "Bu bir deneme, yanılabilir. Bir yerin ağrırsa dur.",
  ],
  start: "Başlat",
  again: "Bir set daha yap",
  other_move: "Başka hareket seç",
  finish: "Seti bitir",
  loading: "Kamera hazırlanıyor",
  switch_camera: "Kamerayı değiştir",
  sound_on: "Ses açık",
  sound_off: "Ses kapalı",
  mine: "Yanlış kişiyi izliyorsam ekranda kendine dokun.",
  no_permission: "Kamera izni kapalı. Ayarlardan izin ver, sonra tekrar dene.",
  no_camera: "Kamera açılamadı. Kamerayı kullanan diğer uygulamaları kapat, sonra tekrar dene.",
  load_failed: "Form kontrolü başlatılamadı. Bağlantını kontrol et, sonra tekrar dene.",
  nobody: "Kameranın karşısına geç.",
  too_close: "Biraz geri git, tamamın görünmüyor.",
  too_far: "Biraz yaklaş.",
  ready: "Yerin iyi",
  begin: "Yerin iyi, başlayabilirsin.",
  lost: "Seni göremiyorum.",
  right: "Doğru",
  unseen: "Bu tekrarı iyi göremedim.",
  not_counted: "Saymadım",
  right_way: "Doğrusu böyle",
  best: "En iyi tekrarın",
  worst: "Düzelteceğin tekrar",
  drawing: "Çizim, görüntü değil",
  result: "Setin",
  nothing: "Bu sette tekrar göremedim.",
  none_counted: "Bu sette saydığım tekrar yok.",
  all_good: "Gördüğüm tekrarların hepsi doğruydu. Aynen devam et.",
  one_thing: "Sonraki sette tek şeye odaklan",
  score: "doğru tekrar",
  unseen_count: "{n} tekrarı iyi göremedim, bunları doğru saymadım.",
  refused_title: "Saymadıklarım ve nedeni",
  refused_note: "Sence doğruydularsa kaydı paylaş.",
  times: "{n} kez",
  reps: "Tekrarlar",
  rep: "{n}. tekrar",
  blind: "Bu açıdan göremediklerim: {list}.",
  check: "Yanıldım mı?",
  check_why: "Yanlış değerlendirdiğim tekrarlara dokun, sonra kaydı paylaş. Kayıtta yalnızca eklem noktaları var, görüntün yok.",
  was_good: "yanlış değerlendirildi",
  share: "Nokta kaydını paylaş",
  shared_note: "Sen paylaşmadıkça hiçbir yere gitmez.",
  moves: { squat: "Squat", curl: "Biceps curl", press: "Omuz press" },
  place: {
    squat: "Başından ayaklarına kadar görün. En çok hatayı çaprazdan görürüm.",
    curl: "Başından kalçana kadar görün. Önden, çapraz ya da yandan olur.",
    press: "Kalçandan, yukarı kalkan ellerine kadar görün. Önünü kameraya dön, yandan çok az hata görürüm.",
  },
  paths: {
    squat: "Kalçanı sandalyeye oturur gibi indir, sonra doğrul.",
    curl: "Dirseğini yanında tut, elini omzuna kaldır, sonra indir.",
    press: "Ellerini omuz hizasından başının üstüne it, sonra indir.",
  },
  feet_apart: { name: "Ayakların yan yana değildi", cue: "İki ayağını aynı hizada yere bas." },
  wrong_path: "Hareketin yolu farklıydı",
  faults: {
    partial_depth: { name: "Yeterince inmedin", cue: "Biraz daha in.", why: "Kalçan diz hizasına gelince bacakların tam çalışır." },
    knees_cave: { name: "Dizlerin içe kaçtı", cue: "Dizlerini dışa it.", why: "Dizlerin ayak uçlarınla aynı yöne bakarsa yük eklemine değil kaslarına biner." },
    chest_drops: { name: "Göğsün öne düştü", cue: "Göğsünü dik tut.", why: "Gövden fazla eğilince yük bacaklarından beline geçer." },
    heels_lift: { name: "Topukların kalktı", cue: "Topuklarını yere bas.", why: "Topukların yerdeyken dengeli durur ve daha güçlü itersin." },
    leans_sideways: { name: "Yana kaydın", cue: "Ağırlığını iki bacağına eşit ver.", why: "Yana kayınca bir bacağın ve belinin bir yanı fazla yüklenir." },
    torso_swings: { name: "Gövdenle salladın", cue: "Gövdeni sabit tut.", why: "Sallanınca ağırlığı kolun değil belin kaldırır." },
    elbow_drifts: { name: "Dirseğin öne kaydı", cue: "Dirseğini yanında tut.", why: "Dirseğin sabit kalınca işi biceps yapar." },
    no_full_stretch: { name: "Kolunu tam açmadın", cue: "Kollarını aşağıda tam aç.", why: "Tam açılan kas daha çok çalışır." },
    partial_top: { name: "Yukarıda yarım kaldı", cue: "Yukarı kadar kaldır.", why: "Son kısım kasın en çok sıkıştığı yerdir." },
    forearm_tilts: { name: "Bileğin dirseğinin üstünde değildi", cue: "Bileklerini dirseklerinin üstünde tut.", why: "Ön kolun dik durursa omzun daha az zorlanır." },
    uneven_arms: { name: "Kolların eşit kalkmadı", cue: "İki kolunu birlikte kaldır.", why: "Bir kol geride kalınca diğer omzun fazla yüklenir." },
    leans_back: { name: "Geriye yaslandın", cue: "Karnını sık, geriye yaslanma.", why: "Geriye yaslanınca yük beline biner." },
  },
};

const en: Words = {
  title: "Form check trial",
  pick: "Which exercise will you do?",
  intro: [
    "Lean your phone against something at waist height and step 2 to 3 metres back.",
    "After every rep I say whether it was right. I also say when I could not see it.",
    "No video is saved, and none leaves your phone.",
    "This is a trial and can be wrong. Stop if anything hurts.",
  ],
  start: "Start",
  again: "Do another set",
  other_move: "Choose another exercise",
  finish: "Finish set",
  loading: "Getting the camera ready",
  switch_camera: "Switch camera",
  sound_on: "Sound on",
  sound_off: "Sound off",
  mine: "If I follow the wrong person, tap yourself on the screen.",
  no_permission: "Camera access is off. Allow it in Settings, then try again.",
  no_camera: "The camera did not open. Close other apps that use it, then try again.",
  load_failed: "The form check did not start. Check your connection, then try again.",
  nobody: "Step in front of the camera.",
  too_close: "Step back a little, I cannot see all of you.",
  too_far: "Come a little closer.",
  ready: "Good spot",
  begin: "Good spot, you can begin.",
  lost: "I cannot see you.",
  right: "Right",
  unseen: "I could not see that rep well.",
  not_counted: "Not counted",
  right_way: "The right way",
  best: "Your best rep",
  worst: "The rep to fix",
  drawing: "A drawing, not a picture",
  result: "Your set",
  nothing: "I saw no reps in this set.",
  none_counted: "I counted no reps in this set.",
  all_good: "Every rep I saw was right. Keep doing this.",
  one_thing: "Focus on one thing next set",
  score: "right reps",
  unseen_count: "I could not see {n} reps well and did not count them as right.",
  refused_title: "What I did not count, and why",
  refused_note: "If you think they were right, share the recording.",
  times: "{n} times",
  reps: "Reps",
  rep: "Rep {n}",
  blind: "What I cannot see from this angle: {list}.",
  check: "Was I wrong?",
  check_why: "Tap the reps I judged wrong, then share the recording. It holds only joint positions, no pictures.",
  was_good: "judged wrong",
  share: "Share joint recording",
  shared_note: "It goes nowhere unless you share it.",
  moves: { squat: "Squat", curl: "Biceps curl", press: "Shoulder press" },
  place: {
    squat: "Be visible from head to feet. I see the most mistakes at an angle.",
    curl: "Be visible from head to hips. Front, angle or side all work.",
    press: "Be visible from your hips to your raised hands. Face the camera, from the side I see very few mistakes.",
  },
  paths: {
    squat: "Lower your hips as if you sit on a chair, then stand up.",
    curl: "Keep your elbow at your side, lift your hand to your shoulder, then lower it.",
    press: "Push your hands from your shoulders to above your head, then lower them.",
  },
  feet_apart: { name: "Your feet were not level", cue: "Put both feet on the floor side by side." },
  wrong_path: "The movement took another path",
  faults: {
    partial_depth: { name: "Not deep enough", cue: "Go a little deeper.", why: "Your legs do the full work once your hips reach knee height." },
    knees_cave: { name: "Knees moved inward", cue: "Push your knees out.", why: "Knees that point the same way as your toes put the load on muscles, not joints." },
    chest_drops: { name: "Chest dropped", cue: "Keep your chest up.", why: "Leaning too far moves the load from your legs to your lower back." },
    heels_lift: { name: "Heels came up", cue: "Keep your heels down.", why: "With your heels down you stay balanced and push harder." },
    leans_sideways: { name: "Shifted to one side", cue: "Put equal weight on both legs.", why: "Shifting overloads one leg and one side of your back." },
    torso_swings: { name: "Swung your body", cue: "Keep your body still.", why: "When you swing, your back lifts the weight instead of your arm." },
    elbow_drifts: { name: "Elbow moved forward", cue: "Keep your elbow at your side.", why: "With a still elbow your biceps does the work." },
    no_full_stretch: { name: "Arm not fully straight", cue: "Straighten your arms at the bottom.", why: "A muscle works more when it stretches fully." },
    partial_top: { name: "Stopped short at the top", cue: "Lift all the way up.", why: "The last part is where the muscle squeezes the most." },
    forearm_tilts: { name: "Wrists not above elbows", cue: "Keep your wrists above your elbows.", why: "Upright forearms put less strain on your shoulders." },
    uneven_arms: { name: "Arms not level", cue: "Lift both arms together.", why: "If one arm lags, the other shoulder takes too much." },
    leans_back: { name: "Leaned back", cue: "Tighten your belly and stay upright.", why: "Leaning back puts the load on your lower back." },
  },
};

/** The trial speaks two languages. The others follow once it has proved itself. */
export const wordsFor = (lang: string): { words: Words; lang: "tr" | "en" } =>
  lang.toLowerCase().startsWith("tr") ? { words: tr, lang: "tr" } : { words: en, lang: "en" };

/** What was wrong and what to do about it, for a movement that was not counted. */
export const reasonWords = (words: Words, move: MoveId, reason: Reason): { name: string; cue: string } =>
  reason === "wrong_path" ? { name: words.wrong_path, cue: words.paths[move] } : reason === "feet_apart" ? words.feet_apart : words.faults[reason];
