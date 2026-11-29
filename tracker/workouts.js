// =====================================================================
//  workouts.js — exercise library, workout plan generator and
//  calorie-burn estimates (MET × body weight × hours).
// =====================================================================

// [id, English, Arabic, muscle, equipment, kind, MET, unit, tip EN, tip AR]
//  muscle : chest back shoulders biceps triceps quads hams glutes calves core cardio full
//  equip  : none (body weight) · db (dumbbells) · band · kb (kettlebell) · bar (barbell) · machine · cable · pullup (bar to hang from)
//  kind   : c = compound · i = isolation · cardio
//  unit   : reps · sec · min
const X = [
  // chest
  ['pushup', 'Push-up', 'ضغط', 'chest', 'none', 'c', 4, 'reps', 'Body in one straight line, chest to the floor, push away.', 'جسمك في خط مستقيم، انزل بصدرك للأرض واطلع.'],
  ['knee-pushup', 'Knee push-up', 'ضغط على الركبة', 'chest', 'none', 'c', 3.5, 'reps', 'Easier push-up from the knees. Keep hips in line.', 'ضغط أسهل على الركبتين. خلي الحوض في خط مع ظهرك.'],
  ['incline-pushup', 'Incline push-up (hands on bench)', 'ضغط مائل (الإيدين على كنبة)', 'chest', 'none', 'c', 3.5, 'reps', 'Hands on a bench or bed makes it easier.', 'الإيدين على كنبة أو سرير بيسهّل التمرين.'],
  ['decline-pushup', 'Decline push-up (feet up)', 'ضغط عكسي (الرجلين على كرسي)', 'chest', 'none', 'c', 4.5, 'reps', 'Feet on a chair: works the upper chest.', 'الرجلين على كرسي: بيشتغل على أعلى الصدر.'],
  ['diamond-pushup', 'Diamond push-up', 'ضغط ضيق (دايموند)', 'triceps', 'none', 'c', 4.5, 'reps', 'Hands close together under the chest.', 'الإيدين قريبين من بعض تحت الصدر.'],
  ['db-bench', 'Dumbbell bench press', 'ضغط بالدمبل على البنش', 'chest', 'db', 'c', 5, 'reps', 'Lower slowly to chest level, press up over the chest.', 'نزّل ببطء لمستوى الصدر واضغط لفوق.'],
  ['db-floor-press', 'Dumbbell floor press', 'ضغط دمبل على الأرض', 'chest', 'db', 'c', 4.5, 'reps', 'Lying on the floor; elbows touch the floor lightly.', 'نايم على الأرض؛ الكوع يلمس الأرض بخفة.'],
  ['db-incline', 'Incline dumbbell press', 'ضغط دمبل مائل', 'chest', 'db', 'c', 5, 'reps', 'Bench at 30°, press up and slightly back.', 'البنش مائل 30 درجة، اضغط لفوق.'],
  ['db-fly', 'Dumbbell fly', 'تفتيح بالدمبل', 'chest', 'db', 'i', 4, 'reps', 'Soft elbows, open wide, squeeze the chest to close.', 'الكوع مثني شوية، افتح وقفل بعضلة الصدر.'],
  ['bench-press', 'Barbell bench press', 'بنش بريس بالبار', 'chest', 'bar', 'c', 6, 'reps', 'Feet flat, bar to mid-chest, press up. Use a spotter for heavy sets.', 'رجلك ثابتة، البار لنص الصدر واضغط. خلي حد معاك في الأوزان التقيلة.'],
  ['incline-bench', 'Incline barbell press', 'بنش مائل بالبار', 'chest', 'bar', 'c', 6, 'reps', 'Bench at 30°, bar to upper chest.', 'البنش مائل 30 درجة، البار لأعلى الصدر.'],
  ['chest-press-machine', 'Chest press machine', 'جهاز ضغط الصدر', 'chest', 'machine', 'c', 5, 'reps', 'Handles at chest level, push without locking elbows.', 'المقابض في مستوى الصدر، ادفع من غير ما تقفل الكوع.'],
  ['pec-deck', 'Pec deck / machine fly', 'جهاز التفتيح (بيك دك)', 'chest', 'machine', 'i', 4, 'reps', 'Squeeze the pads together, return slowly.', 'اقفل بعضلة الصدر وارجع ببطء.'],
  ['cable-crossover', 'Cable crossover', 'كروس أوفر كابل', 'chest', 'cable', 'i', 4, 'reps', 'Step forward, bring hands together in front of the chest.', 'خطوة لقدام، هات إيديك قدام صدرك.'],
  ['dips', 'Dips (chest/triceps)', 'متوازي (ديبس)', 'triceps', 'pullup', 'c', 6, 'reps', 'Lean forward for chest, upright for triceps.', 'ميل لقدام للصدر، وفرد للترايسبس.'],
  ['band-chest-press', 'Band chest press', 'ضغط صدر بالأستك', 'chest', 'band', 'c', 4, 'reps', 'Band behind your back, press forward.', 'الأستك ورا ضهرك وادفع لقدام.'],
  // back
  ['pullup', 'Pull-up', 'عقلة', 'back', 'pullup', 'c', 8, 'reps', 'Hang, pull chest to the bar, lower fully.', 'اتعلق، اسحب صدرك للبار وانزل للآخر.'],
  ['chinup', 'Chin-up', 'عقلة قبضة عكسية', 'back', 'pullup', 'c', 8, 'reps', 'Palms facing you; more biceps.', 'كف الإيد ناحيتك؛ بيشغّل البايسبس أكتر.'],
  ['negative-pullup', 'Negative pull-up', 'عقلة سلبية (نزول بطيء)', 'back', 'pullup', 'c', 6, 'reps', 'Jump to the top, lower slowly in 3–5 seconds.', 'اطلع بالنط وانزل ببطء في 3–5 ثواني.'],
  ['inverted-row', 'Inverted row (under a table)', 'سحب مقلوب (تحت ترابيزة)', 'back', 'none', 'c', 4.5, 'reps', 'Lie under a sturdy table, pull chest to the edge.', 'نام تحت ترابيزة متينة واسحب صدرك لحرفها.'],
  ['superman', 'Superman hold', 'سوبرمان', 'back', 'none', 'i', 3, 'sec', 'Lying face down, lift arms and legs, hold.', 'نايم على بطنك، ارفع إيديك ورجليك واثبت.'],
  ['towel-row', 'Door towel row', 'سحب بالفوطة على الباب', 'back', 'none', 'c', 4, 'reps', 'Towel around a door handle, lean back and pull.', 'فوطة حوالين أوكرة الباب، ميل لورا واسحب.'],
  ['db-row', 'One-arm dumbbell row', 'سحب دمبل بإيد واحدة', 'back', 'db', 'c', 5, 'reps', 'Hand and knee on bench, pull the dumbbell to your hip.', 'إيد وركبة على البنش، اسحب الدمبل لوسطك.'],
  ['db-bent-row', 'Bent-over dumbbell row', 'سحب دمبل منحني', 'back', 'db', 'c', 5, 'reps', 'Hinge at hips, flat back, pull both dumbbells to ribs.', 'انحني من الحوض وظهرك مفرود، اسحب الدمبلين للضلوع.'],
  ['db-pullover', 'Dumbbell pullover', 'بول أوفر بالدمبل', 'back', 'db', 'i', 4, 'reps', 'Lying on bench, lower dumbbell behind head with straight arms.', 'نايم على البنش، نزّل الدمبل ورا راسك وإيدك مفرودة.'],
  ['band-row', 'Band row', 'سحب بالأستك', 'back', 'band', 'c', 4, 'reps', 'Anchor the band, pull elbows back, squeeze shoulder blades.', 'ثبّت الأستك واسحب الكوع لورا واضغط لوحي الكتف.'],
  ['lat-pulldown', 'Lat pulldown', 'سحب أمامي (لات بول داون)', 'back', 'cable', 'c', 5, 'reps', 'Pull the bar to upper chest, lean back slightly.', 'اسحب البار لأعلى الصدر وميل لورا سنة.'],
  ['seated-row', 'Seated cable row', 'سحب أرضي كابل', 'back', 'cable', 'c', 5, 'reps', 'Sit tall, pull handle to belly, squeeze back.', 'اقعد مفرود واسحب للبطن واضغط ضهرك.'],
  ['barbell-row', 'Barbell row', 'سحب بالبار منحني', 'back', 'bar', 'c', 6, 'reps', 'Hinge, flat back, pull bar to lower ribs.', 'انحني وظهرك مفرود، اسحب البار لتحت الصدر.'],
  ['tbar-row', 'T-bar row', 'سحب تي بار', 'back', 'machine', 'c', 6, 'reps', 'Chest on pad if available, pull handles to chest.', 'صدرك على المسند لو موجود، اسحب للصدر.'],
  ['machine-row', 'Machine row', 'جهاز السحب', 'back', 'machine', 'c', 5, 'reps', 'Chest on pad, pull elbows back.', 'صدرك على المسند واسحب الكوع لورا.'],
  ['straight-arm-pulldown', 'Straight-arm pulldown', 'سحب بإيد مفرودة كابل', 'back', 'cable', 'i', 4, 'reps', 'Arms straight, push the bar down to your thighs.', 'إيدك مفرودة، نزّل البار لحد فخدك.'],
  ['deadlift', 'Deadlift', 'رفعة ميتة (ديدليفت)', 'hams', 'bar', 'c', 6, 'reps', 'Bar over mid-foot, flat back, push the floor away. Learn with light weight.', 'البار فوق نص القدم، ظهرك مفرود، ادفع الأرض. اتعلمها بوزن خفيف.'],
  ['back-extension', 'Back extension', 'تمرين أسفل الظهر (باك إكستنشن)', 'back', 'machine', 'i', 3.5, 'reps', 'Hinge at hips, rise until body is straight.', 'انحني من الحوض واطلع لحد ما جسمك يتفرد.'],
  // shoulders
  ['pike-pushup', 'Pike push-up', 'ضغط بايك للكتف', 'shoulders', 'none', 'c', 4.5, 'reps', 'Hips high, lower your head toward the floor.', 'الحوض لفوق، نزّل راسك ناحية الأرض.'],
  ['db-shoulder-press', 'Dumbbell shoulder press', 'ضغط كتف بالدمبل', 'shoulders', 'db', 'c', 5, 'reps', 'Press dumbbells overhead, don\'t arch your back.', 'اضغط الدمبل فوق راسك من غير ما تقوّس ضهرك.'],
  ['arnold-press', 'Arnold press', 'ضغط أرنولد', 'shoulders', 'db', 'c', 5, 'reps', 'Start palms facing you, rotate as you press.', 'ابدأ وكفك ناحيتك ولف وانت بتضغط.'],
  ['lateral-raise', 'Lateral raise', 'رفرفة جانبي', 'shoulders', 'db', 'i', 3.5, 'reps', 'Raise to shoulder height with soft elbows.', 'ارفع لمستوى الكتف والكوع مثني سنة.'],
  ['front-raise', 'Front raise', 'رفرفة أمامي', 'shoulders', 'db', 'i', 3.5, 'reps', 'Raise in front to shoulder height.', 'ارفع قدامك لمستوى الكتف.'],
  ['rear-delt-fly', 'Rear delt fly', 'رفرفة خلفي', 'shoulders', 'db', 'i', 3.5, 'reps', 'Bent over, open arms to the sides.', 'منحني، افتح إيديك للجنب.'],
  ['band-pull-apart', 'Band pull-apart', 'فتح الأستك', 'shoulders', 'band', 'i', 3, 'reps', 'Arms straight, pull the band apart to your chest.', 'إيدك مفرودة، افتح الأستك لحد صدرك.'],
  ['band-shoulder-press', 'Band shoulder press', 'ضغط كتف بالأستك', 'shoulders', 'band', 'c', 4, 'reps', 'Stand on band, press overhead.', 'اقف على الأستك واضغط فوق راسك.'],
  ['ohp', 'Barbell overhead press', 'ضغط كتف بالبار', 'shoulders', 'bar', 'c', 6, 'reps', 'Standing, press bar overhead, squeeze glutes.', 'واقف، اضغط البار فوق راسك وشد المؤخرة.'],
  ['machine-shoulder-press', 'Shoulder press machine', 'جهاز ضغط الكتف', 'shoulders', 'machine', 'c', 5, 'reps', 'Handles at shoulder level, press up.', 'المقابض في مستوى الكتف واضغط لفوق.'],
  ['cable-lateral', 'Cable lateral raise', 'رفرفة جانبي كابل', 'shoulders', 'cable', 'i', 3.5, 'reps', 'One arm at a time, raise to the side.', 'إيد إيد، ارفع للجنب.'],
  ['face-pull', 'Face pull', 'فيس بول', 'shoulders', 'cable', 'i', 3.5, 'reps', 'Rope at face height, pull to your eyes, elbows high.', 'الحبل في مستوى الوش، اسحب لعينك والكوع لفوق.'],
  ['upright-row', 'Upright row (dumbbells)', 'سحب عمودي بالدمبل', 'shoulders', 'db', 'i', 4, 'reps', 'Pull to chest height, elbows lead.', 'اسحب لمستوى الصدر والكوع هو اللي يقود.'],
  // biceps
  ['db-curl', 'Dumbbell curl', 'تبادل بايسبس بالدمبل', 'biceps', 'db', 'i', 3.5, 'reps', 'Elbows by your sides, curl up, lower slowly.', 'الكوع جنبك، ارفع ونزّل ببطء.'],
  ['hammer-curl', 'Hammer curl', 'هامر كيرل', 'biceps', 'db', 'i', 3.5, 'reps', 'Palms facing each other.', 'الكفين قصاد بعض.'],
  ['concentration-curl', 'Concentration curl', 'بايسبس تركيز', 'biceps', 'db', 'i', 3, 'reps', 'Seated, elbow on inner thigh.', 'قاعد، الكوع على فخدك من جوه.'],
  ['band-curl', 'Band curl', 'بايسبس بالأستك', 'biceps', 'band', 'i', 3, 'reps', 'Stand on band and curl.', 'اقف على الأستك وارفع.'],
  ['towel-curl', 'Towel / backpack curl', 'بايسبس بشنطة أو فوطة', 'biceps', 'none', 'i', 3, 'reps', 'Curl a loaded backpack or water bottles.', 'ارفع شنطة فيها حاجات أو إزايز مياه.'],
  ['barbell-curl', 'Barbell curl', 'بايسبس بالبار', 'biceps', 'bar', 'i', 4, 'reps', 'Elbows still, curl the bar to the chest.', 'الكوع ثابت، ارفع البار للصدر.'],
  ['cable-curl', 'Cable curl', 'بايسبس كابل', 'biceps', 'cable', 'i', 3.5, 'reps', 'Constant tension, squeeze at the top.', 'شد مستمر واضغط فوق.'],
  ['preacher-curl', 'Preacher curl (machine)', 'بايسبس على المسند', 'biceps', 'machine', 'i', 3.5, 'reps', 'Arms on the pad, full range.', 'دراعك على المسند، مدى حركة كامل.'],
  // triceps
  ['bench-dip', 'Bench dip', 'ديبس على الكنبة', 'triceps', 'none', 'i', 4, 'reps', 'Hands on a bench behind you, bend elbows to 90°.', 'إيديك على كنبة وراك، اثني الكوع 90 درجة.'],
  ['db-overhead-ext', 'Overhead dumbbell extension', 'ترايسبس دمبل فوق الراس', 'triceps', 'db', 'i', 3.5, 'reps', 'Dumbbell behind head, extend up.', 'الدمبل ورا راسك وافرد لفوق.'],
  ['db-kickback', 'Dumbbell kickback', 'ترايسبس كيك باك', 'triceps', 'db', 'i', 3, 'reps', 'Bent over, straighten the arm back.', 'منحني، افرد دراعك لورا.'],
  ['skull-crusher', 'Skull crusher', 'ترايسبس نايم (سكل كراشر)', 'triceps', 'db', 'i', 3.5, 'reps', 'Lying, lower weights to forehead, extend.', 'نايم، نزّل الوزن لجبهتك وافرد.'],
  ['band-pushdown', 'Band pushdown', 'ترايسبس بالأستك', 'triceps', 'band', 'i', 3, 'reps', 'Band anchored high, push down.', 'الأستك متثبت فوق وادفع لتحت.'],
  ['rope-pushdown', 'Rope pushdown', 'ترايسبس حبل كابل', 'triceps', 'cable', 'i', 3.5, 'reps', 'Elbows by your sides, push down, spread the rope.', 'الكوع جنبك، ادفع لتحت وافتح الحبل.'],
  ['close-grip-bench', 'Close-grip bench press', 'بنش قبضة ضيقة', 'triceps', 'bar', 'c', 5.5, 'reps', 'Hands shoulder-width, elbows close.', 'الإيدين بعرض الكتف والكوع قريب.'],
  // quads / legs
  ['squat-bw', 'Body-weight squat', 'سكوات بوزن الجسم', 'quads', 'none', 'c', 5, 'reps', 'Feet shoulder-width, sit back and down, knees follow toes.', 'رجلك بعرض الكتف، انزل لورا والركبة في اتجاه الصوابع.'],
  ['jump-squat', 'Jump squat', 'سكوات بالنط', 'quads', 'none', 'c', 8, 'reps', 'Squat then jump, land softly.', 'سكوات ونط وانزل بخفة.'],
  ['lunge', 'Lunge', 'طعن (لانجز)', 'quads', 'none', 'c', 4.5, 'reps', 'Step forward, both knees to 90°.', 'خطوة لقدام والركبتين 90 درجة.'],
  ['split-squat', 'Bulgarian split squat', 'سكوات بلغاري', 'quads', 'none', 'c', 5, 'reps', 'Back foot on a chair, lower straight down.', 'الرجل الورانية على كرسي وانزل لتحت.'],
  ['step-up', 'Step-up', 'طلوع على كرسي (ستيب أب)', 'quads', 'none', 'c', 5, 'reps', 'Step onto a sturdy chair or step, drive through the heel.', 'اطلع على كرسي متين وادفع بكعبك.'],
  ['wall-sit', 'Wall sit', 'قعدة الحيطة', 'quads', 'none', 'i', 3.5, 'sec', 'Back on the wall, thighs parallel to the floor.', 'ضهرك على الحيطة وفخدك موازي للأرض.'],
  ['goblet-squat', 'Goblet squat', 'سكوات جوبلت بالدمبل', 'quads', 'db', 'c', 5.5, 'reps', 'Hold one dumbbell at the chest, squat deep.', 'امسك دمبل عند صدرك وانزل سكوات.'],
  ['db-lunge', 'Dumbbell lunge', 'لانجز بالدمبل', 'quads', 'db', 'c', 5, 'reps', 'Dumbbells at sides, step and lower.', 'الدمبل جنبك، خطوة وانزل.'],
  ['db-split-squat', 'Dumbbell Bulgarian split squat', 'بلغاري بالدمبل', 'quads', 'db', 'c', 5.5, 'reps', 'Back foot on bench, dumbbells at sides.', 'الرجل الورانية على البنش والدمبل جنبك.'],
  ['back-squat', 'Barbell back squat', 'سكوات بالبار', 'quads', 'bar', 'c', 6, 'reps', 'Bar on upper back, brace, squat to parallel or lower.', 'البار على أعلى ضهرك، شد بطنك وانزل للموازي أو أكتر.'],
  ['front-squat', 'Front squat', 'سكوات أمامي', 'quads', 'bar', 'c', 6, 'reps', 'Bar on front of shoulders, elbows high.', 'البار قدام الكتف والكوع لفوق.'],
  ['leg-press', 'Leg press', 'جهاز دفع الرجل (ليج بريس)', 'quads', 'machine', 'c', 5.5, 'reps', 'Lower until knees ~90°, don\'t lock knees.', 'انزل لحد ما الركبة تبقى 90 درجة ومتقفلش الركبة.'],
  ['hack-squat', 'Hack squat', 'هاك سكوات', 'quads', 'machine', 'c', 5.5, 'reps', 'Back on pad, squat deep.', 'ضهرك على المسند وانزل.'],
  ['leg-extension', 'Leg extension', 'جهاز رفرفة أمامي للرجل', 'quads', 'machine', 'i', 4, 'reps', 'Straighten legs, squeeze, lower slowly.', 'افرد رجلك واضغط ونزّل ببطء.'],
  // hamstrings & glutes
  ['glute-bridge', 'Glute bridge', 'كوبري المؤخرة', 'glutes', 'none', 'i', 3.5, 'reps', 'Lying, push hips up, squeeze glutes.', 'نايم، ارفع الحوض لفوق واضغط المؤخرة.'],
  ['single-leg-bridge', 'Single-leg glute bridge', 'كوبري برجل واحدة', 'glutes', 'none', 'i', 4, 'reps', 'One foot down, other leg up, lift hips.', 'رجل على الأرض والتانية لفوق وارفع الحوض.'],
  ['hip-thrust-bw', 'Hip thrust (back on sofa)', 'هيب ثرست (ضهرك على كنبة)', 'glutes', 'none', 'c', 4, 'reps', 'Upper back on sofa, drive hips up.', 'أعلى ضهرك على الكنبة وادفع الحوض لفوق.'],
  ['sl-rdl-bw', 'Single-leg Romanian deadlift', 'ديدليفت روماني برجل واحدة', 'hams', 'none', 'c', 4, 'reps', 'Hinge on one leg, flat back, reach down.', 'انحني على رجل واحدة وظهرك مفرود.'],
  ['nordic-curl', 'Nordic curl (assisted)', 'نورديك للخلفية', 'hams', 'none', 'i', 4.5, 'reps', 'Feet anchored, lower your body forward slowly.', 'رجليك متثبتة، نزّل جسمك لقدام ببطء.'],
  ['db-rdl', 'Dumbbell Romanian deadlift', 'ديدليفت روماني بالدمبل', 'hams', 'db', 'c', 5, 'reps', 'Push hips back, dumbbells slide down the legs, flat back.', 'زق الحوض لورا والدمبل ينزل على رجلك وظهرك مفرود.'],
  ['db-hip-thrust', 'Dumbbell hip thrust', 'هيب ثرست بالدمبل', 'glutes', 'db', 'c', 4.5, 'reps', 'Dumbbell on hips, back on bench, drive up.', 'الدمبل على الحوض وضهرك على البنش وادفع لفوق.'],
  ['kb-swing', 'Kettlebell swing', 'كيتل بل سوينج', 'glutes', 'kb', 'c', 9, 'reps', 'Hinge and snap hips forward; arms just guide.', 'انحني واقذف بالحوض لقدام؛ الإيدين بتوجّه بس.'],
  ['rdl', 'Barbell Romanian deadlift', 'ديدليفت روماني بالبار', 'hams', 'bar', 'c', 6, 'reps', 'Soft knees, push hips back, feel the hamstrings stretch.', 'الركبة مثنية سنة، الحوض لورا وحس بشد الخلفية.'],
  ['hip-thrust', 'Barbell hip thrust', 'هيب ثرست بالبار', 'glutes', 'bar', 'c', 5, 'reps', 'Pad on the bar, drive hips up, pause at top.', 'حط مخدة على البار، ادفع لفوق واثبت ثانية.'],
  ['leg-curl', 'Leg curl machine', 'جهاز الرجل الخلفية', 'hams', 'machine', 'i', 4, 'reps', 'Curl heels to glutes, lower slowly.', 'اثني رجلك لحد المؤخرة ونزّل ببطء.'],
  ['band-kickback', 'Band glute kickback', 'ركلة خلفية بالأستك', 'glutes', 'band', 'i', 3, 'reps', 'Kick one leg back against the band.', 'ارفس رجل لورا ضد الأستك.'],
  ['cable-kickback', 'Cable glute kickback', 'ركلة خلفية كابل', 'glutes', 'cable', 'i', 3.5, 'reps', 'Ankle strap, kick back, squeeze glute.', 'رباط في الكاحل، ارفس لورا واضغط المؤخرة.'],
  ['hip-abduction', 'Hip abduction machine', 'جهاز فتح الرجل', 'glutes', 'machine', 'i', 3.5, 'reps', 'Push knees out, return slowly.', 'افتح الركبتين وارجع ببطء.'],
  // calves
  ['calf-raise', 'Standing calf raise', 'سمانة واقف', 'calves', 'none', 'i', 3, 'reps', 'Rise on toes, pause, lower slowly (on a step for more range).', 'اطلع على صوابعك واثبت ونزّل ببطء (على سلمة لمدى أكبر).'],
  ['db-calf-raise', 'Dumbbell calf raise', 'سمانة بالدمبل', 'calves', 'db', 'i', 3.5, 'reps', 'Hold dumbbells, rise on toes.', 'امسك الدمبل واطلع على صوابعك.'],
  ['machine-calf', 'Calf raise machine', 'جهاز السمانة', 'calves', 'machine', 'i', 3.5, 'reps', 'Full stretch at bottom, squeeze at top.', 'افرد للآخر تحت واضغط فوق.'],
  // core
  ['plank', 'Plank', 'بلانك', 'core', 'none', 'i', 3.5, 'sec', 'Forearms down, body straight, squeeze belly and glutes.', 'على الكوعين، جسمك مستقيم، شد بطنك والمؤخرة.'],
  ['side-plank', 'Side plank', 'بلانك جانبي', 'core', 'none', 'i', 3.5, 'sec', 'On one forearm, hips up.', 'على كوع واحد والحوض لفوق.'],
  ['crunch', 'Crunch', 'كرانش (بطن)', 'core', 'none', 'i', 3, 'reps', 'Lift shoulders off the floor, don\'t pull your neck.', 'ارفع كتفك من الأرض ومتشدش رقبتك.'],
  ['leg-raise', 'Lying leg raise', 'رفع الرجلين نايم', 'core', 'none', 'i', 3.5, 'reps', 'Lower back pressed down, raise straight legs.', 'أسفل ضهرك لازق في الأرض وارفع رجلك مفرودة.'],
  ['bicycle-crunch', 'Bicycle crunch', 'بطن عجلة', 'core', 'none', 'i', 4, 'reps', 'Elbow to opposite knee, alternate.', 'الكوع للركبة العكسية وبدّل.'],
  ['mountain-climber', 'Mountain climber', 'متسلق الجبل', 'core', 'none', 'c', 8, 'sec', 'Plank position, drive knees to chest quickly.', 'وضع البلانك وهات ركبك لصدرك بسرعة.'],
  ['dead-bug', 'Dead bug', 'ديد بج', 'core', 'none', 'i', 3, 'reps', 'Lying, extend opposite arm and leg, back flat.', 'نايم، افرد إيد ورجل عكس بعض وضهرك لازق.'],
  ['russian-twist', 'Russian twist', 'رشن تويست', 'core', 'none', 'i', 3.5, 'reps', 'Lean back, rotate side to side.', 'ميل لورا ولف يمين وشمال.'],
  ['hanging-knee-raise', 'Hanging knee raise', 'رفع الركبة متعلق', 'core', 'pullup', 'i', 4, 'reps', 'Hang, bring knees to chest without swinging.', 'اتعلق وهات ركبك لصدرك من غير مرجحة.'],
  ['cable-crunch', 'Cable crunch', 'بطن كابل', 'core', 'cable', 'i', 3.5, 'reps', 'Kneeling, crunch down with the rope.', 'على ركبك، انزل بالحبل بعضلة البطن.'],
  ['ab-wheel', 'Ab wheel rollout', 'عجلة البطن', 'core', 'machine', 'i', 4.5, 'reps', 'Roll out slowly, keep hips from sagging.', 'اتمد ببطء ومتخليش وسطك يقع.'],
  // full body / conditioning
  ['burpee', 'Burpee', 'بيربي', 'full', 'none', 'c', 8, 'reps', 'Squat, jump feet back, push-up, jump up.', 'سكوات، نط برجلك لورا، ضغطة، ونط لفوق.'],
  ['jumping-jack', 'Jumping jacks', 'جامبينج جاك', 'cardio', 'none', 'cardio', 8, 'min', 'Jump feet out and arms up, then back.', 'نط وافتح رجلك وإيدك لفوق وارجع.'],
  ['high-knees', 'High knees', 'رفع الركبة جري في المكان', 'cardio', 'none', 'cardio', 8, 'min', 'Run in place bringing knees high.', 'اجري في مكانك وارفع ركبك.'],
  ['db-thruster', 'Dumbbell thruster', 'ثرستر بالدمبل', 'full', 'db', 'c', 7, 'reps', 'Squat with dumbbells at shoulders, press up as you stand.', 'سكوات والدمبل عند كتفك واضغط لفوق وانت طالع.'],
  ['farmer-walk', 'Farmer\'s walk', 'مشية المزارع', 'full', 'db', 'c', 6, 'sec', 'Walk tall holding heavy dumbbells.', 'امشي مفرود وانت شايل دمبل تقيل.'],
  ['kb-goblet-clean', 'Kettlebell clean & press', 'كلين وبريس كيتل بل', 'full', 'kb', 'c', 8, 'reps', 'Clean the bell to the shoulder, press overhead.', 'اطلع الكيتل لكتفك واضغط فوق راسك.'],
  // cardio
  ['walk', 'Brisk walking', 'مشي سريع', 'cardio', 'none', 'cardio', 4.3, 'min', 'Walk fast enough that talking is a bit harder.', 'امشي بسرعة لدرجة إن الكلام يبقى أصعب سنة.'],
  ['run', 'Running / jogging', 'جري', 'cardio', 'none', 'cardio', 8.3, 'min', 'Easy pace you could keep talking at.', 'سرعة مريحة تقدر تتكلم فيها.'],
  ['hiit-bw', 'HIIT intervals (30 s on / 30 s off)', 'هيت (30 ثانية شغل / 30 راحة)', 'cardio', 'none', 'cardio', 9, 'min', 'Alternate burpees, squats jumps and high knees.', 'بدّل بين بيربي وسكوات بالنط ورفع الركبة.'],
  ['jump-rope', 'Jump rope', 'نط الحبل', 'cardio', 'none', 'cardio', 11, 'min', 'Small jumps, wrists turn the rope.', 'نطات صغيرة والرسغ هو اللي بيلف الحبل.'],
  ['stairs', 'Stair climbing', 'طلوع السلم', 'cardio', 'none', 'cardio', 8, 'min', 'Steady pace up and down stairs.', 'اطلع وانزل السلم بسرعة ثابتة.'],
  ['treadmill', 'Treadmill (incline walk)', 'مشاية (مشي على ميل)', 'cardio', 'machine', 'cardio', 6, 'min', 'Incline 8–12%, brisk pace, don\'t hold the rails.', 'ميل 8–12%، مشي سريع ومتمسكش في الجوانب.'],
  ['bike', 'Stationary bike', 'عجلة ثابتة', 'cardio', 'machine', 'cardio', 7, 'min', 'Moderate resistance, steady cadence.', 'مقاومة متوسطة وسرعة ثابتة.'],
  ['elliptical', 'Elliptical', 'أوربتراك', 'cardio', 'machine', 'cardio', 5, 'min', 'Push and pull with arms and legs.', 'ادفع واسحب بإيدك ورجلك.'],
  ['rower', 'Rowing machine', 'جهاز التجديف', 'cardio', 'machine', 'cardio', 7, 'min', 'Legs, then body, then arms.', 'الرجل الأول، بعدين الجسم، بعدين الإيدين.'],
];

export const EXERCISES = X.map(([id, en, ar, muscle, equip, kind, met, unit, tip, tipAr]) => ({ id, en, ar, muscle, equip, kind, met, unit, tip, tipAr }));
export const exById = (id) => EXERCISES.find((e) => e.id === id);
export const MUSCLES = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hams', 'glutes', 'calves', 'core', 'full', 'cardio'];
export const MUSCLE_LABEL = { chest: 'Chest', back: 'Back', shoulders: 'Shoulders', biceps: 'Biceps', triceps: 'Triceps', quads: 'Quads (front legs)', hams: 'Hamstrings', glutes: 'Glutes', calves: 'Calves', core: 'Abs & core', full: 'Full body', cardio: 'Cardio' };

export const LOCATIONS = {
  home: ['Home — no equipment', ['none']],
  homeplus: ['Home — pull-up bar & bands', ['none', 'band', 'pullup']],
  homedb: ['Home — dumbbells', ['none', 'db', 'band', 'pullup', 'kb']],
  gym: ['Gym', ['none', 'db', 'band', 'pullup', 'kb', 'bar', 'machine', 'cable']],
};
export const GOALS = {
  fatloss: 'Lose fat',
  muscle: 'Build muscle',
  strength: 'Get stronger',
  general: 'General fitness & health',
  endurance: 'Endurance & cardio',
  toning: 'Tone & shape (glutes, legs, core)',
};
export const LEVELS = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' };

// Everyday activities for quick logging (MET values from the Compendium of Physical Activities)
export const ACTIVITIES = [
  ['walking', 'Walking', 'مشي', 3.5], ['brisk', 'Brisk walking', 'مشي سريع', 4.3], ['running', 'Running (8 km/h)', 'جري (8 كم/س)', 8.3],
  ['running10', 'Running (10 km/h)', 'جري (10 كم/س)', 9.8], ['cycling', 'Cycling', 'عجلة', 7.5], ['swimming', 'Swimming', 'سباحة', 6],
  ['football', 'Football', 'كورة', 7], ['padel', 'Padel', 'بادل', 6], ['tennis', 'Tennis', 'تنس', 7.3], ['basketball', 'Basketball', 'باسكت', 6.5],
  ['volleyball', 'Volleyball', 'طايرة', 4], ['squash', 'Squash', 'إسكواش', 7.3], ['boxing', 'Boxing', 'ملاكمة', 9], ['martial', 'Martial arts / kickboxing', 'فنون قتالية / كيك بوكس', 10],
  ['zumba', 'Zumba / aerobics', 'زومبا / أيروبكس', 6.5], ['dancing', 'Dancing', 'رقص', 5], ['yoga', 'Yoga', 'يوجا', 2.5], ['pilates', 'Pilates', 'بيلاتس', 3],
  ['hiking', 'Hiking', 'هايكنج', 6], ['jumprope', 'Jump rope', 'نط الحبل', 11], ['stairs', 'Stairs', 'سلم', 8], ['housework', 'Housework / cleaning', 'شغل البيت', 3.3],
  ['gardening', 'Gardening', 'جنينة', 4], ['crossfit', 'CrossFit / circuit', 'كروس فيت / سيركت', 8], ['strength', 'Weight training', 'حديد', 5],
].map(([id, en, ar, met]) => ({ id, en, ar, met }));

export const kcalBurn = (met, kg, minutes) => Math.round(met * (+kg || 70) * (minutes / 60));

// ---------------- generator ----------------
const S = (muscle, kind = 'c') => ({ muscle, kind });
const DAY = {
  fullA: ['Full body A', [S('quads'), S('chest'), S('back'), S('shoulders'), S('hams'), S('core', 'i'), S('biceps', 'i'), S('triceps', 'i')]],
  fullB: ['Full body B', [S('hams'), S('back'), S('chest'), S('quads'), S('shoulders', 'i'), S('core', 'i'), S('triceps', 'i'), S('biceps', 'i')]],
  fullC: ['Full body C', [S('glutes'), S('chest'), S('back'), S('quads'), S('shoulders'), S('core', 'i'), S('calves', 'i'), S('biceps', 'i')]],
  upper: ['Upper body', [S('chest'), S('back'), S('shoulders'), S('back'), S('chest', 'i'), S('biceps', 'i'), S('triceps', 'i'), S('shoulders', 'i')]],
  lower: ['Lower body', [S('quads'), S('hams'), S('quads'), S('glutes'), S('hams', 'i'), S('calves', 'i'), S('core', 'i'), S('core', 'i')]],
  push: ['Push (chest, shoulders, triceps)', [S('chest'), S('shoulders'), S('chest'), S('chest', 'i'), S('shoulders', 'i'), S('triceps', 'i'), S('triceps', 'i'), S('core', 'i')]],
  pull: ['Pull (back, biceps)', [S('back'), S('back'), S('back'), S('shoulders', 'i'), S('back', 'i'), S('biceps', 'i'), S('biceps', 'i'), S('core', 'i')]],
  legs: ['Legs & core', [S('quads'), S('hams'), S('quads'), S('glutes'), S('hams', 'i'), S('calves', 'i'), S('core', 'i'), S('calves', 'i')]],
  glutes: ['Glutes & legs', [S('glutes'), S('quads'), S('hams'), S('glutes', 'i'), S('quads'), S('glutes', 'i'), S('core', 'i'), S('calves', 'i')]],
  upperTone: ['Upper body & core', [S('back'), S('chest'), S('shoulders'), S('shoulders', 'i'), S('triceps', 'i'), S('biceps', 'i'), S('core', 'i'), S('core', 'i')]],
  cardio: ['Cardio & core', []],
};
const SPLIT = (goal, level, days) => {
  if (goal === 'toning') return [['glutes', 'upperTone'], ['glutes', 'upperTone', 'fullA'], ['glutes', 'upperTone', 'glutes', 'fullB'], ['glutes', 'upperTone', 'legs', 'upperTone', 'cardio'], ['glutes', 'upperTone', 'legs', 'upperTone', 'glutes', 'cardio']][days - 2];
  if (goal === 'endurance') return [['fullA', 'cardio'], ['fullA', 'cardio', 'fullB'], ['fullA', 'cardio', 'fullB', 'cardio'], ['fullA', 'cardio', 'fullB', 'cardio', 'fullC'], ['fullA', 'cardio', 'fullB', 'cardio', 'fullC', 'cardio']][days - 2];
  return {
    2: ['fullA', 'fullB'],
    3: level === 'beginner' ? ['fullA', 'fullB', 'fullC'] : ['push', 'pull', 'legs'],
    4: ['upper', 'lower', 'upper', 'lower'],
    5: goal === 'fatloss' ? ['upper', 'lower', 'cardio', 'upper', 'lower'] : ['push', 'pull', 'legs', 'upper', 'lower'],
    6: ['push', 'pull', 'legs', 'push', 'pull', 'legs'],
  }[days];
};
// Egypt-friendly weekdays (JS: 0 Sun … 5 Fri, 6 Sat); Friday is a rest day by default
const WEEKDAYS = { 2: [6, 2], 3: [6, 1, 3], 4: [6, 0, 2, 3], 5: [6, 0, 1, 3, 4], 6: [6, 0, 1, 2, 3, 4] };
const RX = {
  strength: { c: [5, '3-5', 180], i: [3, '8-10', 90] },
  muscle: { c: [4, '6-10', 120], i: [3, '10-15', 60] },
  fatloss: { c: [3, '10-12', 60], i: [3, '12-15', 45] },
  general: { c: [3, '8-12', 90], i: [3, '12-15', 60] },
  endurance: { c: [3, '15-20', 45], i: [2, '15-20', 30] },
  toning: { c: [3, '10-15', 60], i: [3, '15-20', 45] },
};
export function prescription(ex, goal, level) {
  const kind = ex.kind === 'c' ? 'c' : 'i';
  let [sets, reps, rest] = RX[goal]?.[kind] || RX.general[kind];
  if (level === 'beginner') sets = Math.max(2, sets - 1);
  if (level === 'advanced' && kind === 'c') sets = Math.min(5, sets + 1);
  if (ex.unit === 'sec') reps = level === 'beginner' ? '20-30' : level === 'advanced' ? '45-60' : '30-45';
  return { sets, reps, rest };
}
const slotCount = (minutes) => ({ 30: 4, 45: 5, 60: 6, 75: 7, 90: 8 }[minutes] || 6);

export function generateWorkout({ goal = 'general', level = 'beginner', location = 'home', days = 3, minutes = 45 }) {
  const equip = new Set(LOCATIONS[location]?.[1] || ['none']);
  const avail = EXERCISES.filter((e) => equip.has(e.equip));
  const split = SPLIT(goal, level, days);
  const seen = {}; // how many times each day type was used (to vary repeated days)
  const cardioFinisher = goal === 'fatloss' || goal === 'endurance';
  const cardioPool = avail.filter((e) => e.kind === 'cardio');
  return split.map((key, di) => {
    const [name, slots] = DAY[key];
    const variant = (seen[key] = (seen[key] ?? -1) + 1);
    const used = new Set(), items = [];
    if (key === 'cardio') {
      const c = cardioPool.filter((e) => e.id !== 'walk');
      items.push({ exId: (c[variant % c.length] || cardioPool[0]).id, minutes: Math.round(minutes * 0.6 / 5) * 5 });
      for (const id of ['plank', 'bicycle-crunch', 'mountain-climber', 'leg-raise']) { const ex = avail.find((e) => e.id === id); if (ex) items.push({ exId: id, ...prescription(ex, goal, level) }); }
    } else {
      const n = Math.min(slots.length, slotCount(minutes) - (cardioFinisher ? 1 : 0));
      slots.slice(0, n).forEach((slot, si) => {
        // candidates for this muscle; compounds first for compound slots
        let cands = avail.filter((e) => e.muscle === slot.muscle && e.kind !== 'cardio' && !used.has(e.id));
        const pref = cands.filter((e) => (slot.kind === 'c' ? e.kind === 'c' : e.kind === 'i'));
        if (pref.length) cands = pref;
        if (!cands.length) cands = avail.filter((e) => e.kind !== 'cardio' && !used.has(e.id) && (e.muscle === 'full' || e.muscle === 'core'));
        if (!cands.length) return;
        // use the best equipment available: free weights > machines/cables > bands/bars > body weight
        const rank = location === 'gym'
          ? { bar: 0, db: 0, machine: 1, cable: 1, kb: 2, pullup: 2, band: 3, none: 3 }
          : { db: 0, kb: 1, pullup: 1, band: 2, none: 3 };
        if (level === 'beginner') { rank.bar = 1; rank.machine = 0; }
        cands.sort((a, b) => (rank[a.equip] ?? 3) - (rank[b.equip] ?? 3));
        const top = cands.filter((e) => (rank[e.equip] ?? 3) <= (rank[cands[0].equip] ?? 3) + 1);
        const ex = top[(variant + si) % top.length];
        used.add(ex.id);
        items.push({ exId: ex.id, ...prescription(ex, goal, level) });
      });
      if (cardioFinisher && cardioPool.length) {
        const c = cardioPool[(di + variant) % cardioPool.length];
        items.push({ exId: c.id, minutes: goal === 'endurance' ? 20 : 15 });
      }
    }
    return { id: Math.random().toString(36).slice(2, 9), name, weekday: WEEKDAYS[days]?.[di] ?? null, items };
  });
}

// Minutes and calories for a planned day (strength sets ≈ 40 s work + rest)
export function dayEstimate(day, kg) {
  let min = 5, kcal = kcalBurn(3.5, kg, 5); // warm-up
  for (const it of day.items || []) {
    const ex = exById(it.exId); if (!ex) continue;
    if (ex.kind === 'cardio' || it.minutes) { const m = +it.minutes || 10; min += m; kcal += kcalBurn(ex.met, kg, m); continue; }
    const m = ((+it.sets || 3) * (40 + (+it.rest || 60))) / 60 + 1;
    min += m; kcal += kcalBurn(Math.max(ex.met, 3.5), kg, m);
  }
  return { min: Math.round(min), kcal: Math.round(kcal) };
}
// Estimated one-rep max (Epley) — used to spot personal records
export const e1rm = (kg, reps) => (+kg || 0) * (1 + (+reps || 0) / 30);
