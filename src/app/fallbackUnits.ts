// Tablolar okunamazsa gösterilen yedek ünite listesi ile tablodan bağımsız sabit
// kartlar (Daily Dialogues, Free Module). (App.tsx'ten taşındı.)
import type { Level, Unit } from './types'

// ─── Data ─────────────────────────────────────────────────────────────────────

export function buildUnits(level: Level): Unit[] {
  const sets: Record<Level, Omit<Unit, 'id' | 'completed' | 'locked' | 'progress'>[]> = {
    A1: [
      { title: 'Who am I', topic: 'Requests', grammar: 'To Be', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Who Are You?', topic: 'Self & Others', grammar: 'To Be & Have', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'What Is This?', topic: 'Pointing', grammar: 'Demonstratives', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Where Am I?', topic: 'Places', grammar: 'There Is / Are', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'A Normal Day', topic: 'Routines', grammar: 'Simple Present', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'What Time Is It?', topic: 'Time', grammar: 'Prepositions of Time', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Let\'s Go', topic: 'Movement', grammar: 'Go / Come', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'I Love This', topic: 'Preferences', grammar: 'Like + Noun / -ing', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'My Family', topic: 'Family', grammar: 'Possessives & Plurals', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'What Are They Like?', topic: 'Description', grammar: 'Adjectives', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'How Do I Feel?', topic: 'Feelings', grammar: 'Feel + Adjective', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'I\'d Like This', topic: 'Shopping', grammar: 'Quantifiers', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'I\'m Lost', topic: 'Directions', grammar: 'Imperatives', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'I Don\'t Feel Well', topic: 'Health', grammar: 'Have Got', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Staying in Touch', topic: 'Communication', grammar: 'Can / Could (requests)', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'What Happened Yesterday?', topic: 'Past', grammar: 'Simple Past', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'What\'s Happening Now?', topic: 'Present', grammar: 'Present Continuous', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'What\'s Next?', topic: 'Future', grammar: 'Going To', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Let Me Tell You...', topic: 'Storytelling', grammar: 'Sequencing Words', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Which Is Better?', topic: 'Comparison', grammar: 'Comparatives', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'What I Can Do', topic: 'Ability', grammar: 'Can / Can\'t', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Could You Help Me?', topic: 'Polite Requests', grammar: 'Can / Could / Let\'s', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Putting It All Together', topic: 'Review', grammar: 'Mixed Review', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
    ],
    A2: [
      { title: 'I Want This', topic: 'Requests', grammar: 'Want / Would Like', grammarPlaceholder: true, readingTitle: "Jessica's First Day of School", dictationSentence: "Today is Jessica's first day of kindergarten.", translation: 'Bugün Jessica\'nın anaokulundaki ilk günü.', transcript: "Jessica's first day of school. Today is Jessica's first day of kindergarten, and her parents walk to school. Jessica's mom walks with her to her classroom. Jessica meets her teacher. His name is Mr. Parker. The school bell rings at 8:45 a.m. Jessica hugs and kisses her mom goodbye. Jessica's mom says, \"I love you.\" At 9:00 a.m., Jessica stands for the national anthem. Mr. Parker calls out children's names. Each child yells back, \"Here\". Mr. Parker teaches them about letters. Mr. Parker teaches them about numbers. At 10:15 a.m., the students have recess. Recess is fun. The students get to play and eat. At 10:30 a.m., the students go to gym class. At 11:15 a.m., the students return to Mr. Parker's classroom. Mr. Parker tells the students to sit on the carpet. Mr. Parker reads the students a story. Mr. Parker teaches the students a song. The lunch bell rings.", audioUrl: '/jessicas-first-day.mp3', dictationSegments: [
        {"start":0.48,"end":4.0,"text":"Jessica's first day of school."},
        {"start":4.0,"end":8.33,"text":"Today is Jessica's first day of kindergarten."},
        {"start":8.5,"end":12.0,"text":"and her parents walk to school."},
        {"start":12.0,"end":16.67,"text":"Jessica's mom walks with her to her classroom."},
        {"start":16.83,"end":20.0,"text":"Jessica meets her teacher."},
        {"start":20.17,"end":23.17,"text":"His name is Mr. Parker."},
        {"start":23.17,"end":28.33,"text":"The school bell rings at 8:45 a.m."},
        {"start":30.56,"end":33.0,"text":"Jessica hugs and kisses her mom goodbye."},
        {"start":33.0,"end":37.5,"text":"Jessica's mom says, \"I love you.\""},
        {"start":37.5,"end":43.67,"text":"At 9:00 a.m., Jessica stands for the national anthem."},
        {"start":43.67,"end":47.83,"text":"Mr. Parker calls out children's names."},
        {"start":47.83,"end":51.5,"text":"Each child yells back, \"Here\"."},
        {"start":51.67,"end":56.17,"text":"Mr. Parker teaches them about letters."},
        {"start":56.17,"end":60.83,"text":"Mr. Parker teaches them about numbers."},
        {"start":61.0,"end":66.5,"text":"At 10:15 a.m., the students have recess."},
        {"start":66.5,"end":69.33,"text":"Recess is fun."},
        {"start":69.5,"end":73.0,"text":"The students get to play and eat."},
        {"start":73.17,"end":79.17,"text":"At 10:30 a.m., the students go to gym class."},
        {"start":79.17,"end":85.67,"text":"At 11:15 a.m., the students return to Mr. Parker's classroom."},
        {"start":85.83,"end":90.5,"text":"Mr. Parker tells the students to sit on the carpet."},
        {"start":90.5,"end":94.17,"text":"Mr. Parker reads the students a story."},
        {"start":94.17,"end":98.83,"text":"Mr. Parker teaches the students a song."},
        {"start":98.83,"end":101.67,"text":"The lunch bell rings."}
      ] },
      {
        title: 'Foundations and Rules',
        topic: 'Interview',
        grammar: 'Constitution, Principles and Rights / 1st - 12th',
        unitLabel: '100Q',
        hidePracticeSentence: true,
        dictationSentence: '',
        translation: '',
        transcript: '',
        questionChain: [
          {
            label: '1st Question',
            question: 'What is the supreme law of the land?',
            questionAudioUrl: '/civics-q1-question.mp3',
            questionTranslation: 'Ülkenin en yüksek kanunu nedir?',
            preDefinitionTitle: 'Supreme law of the land',
            preDefinitionText: 'Belirli bir ülkenin coğrafi/hukuki sınırları içindeki en üstün yasasını tanımlar.',
            preAnalogy: 'Hukuk sisteminde yasalar bir piramit gibidir. Piramidin en tepesinde yer alan metin supreme lawdur.',
            answerEn: 'The Constitution',
            answerTr: 'Anayasa',
            answerAudioUrl: '/civics-q1-answer.mp3',
            postAnalogy: 'Devletin gücünü sınırlandıran, vatandaşların temel haklarını güvenceye alan ve ülkedeki diğer tüm kuralları bağlayan en yetkili, en üstün yasa anlamına gelir. Eğer meclis, Anayasa\'ya aykırı bir yasa çıkarırsa, o yasa geçersiz sayılır veya iptal edilir. Onu bir "Ana Kural Kitabı" olarak düşünürsek, ülkede yazılan hiçbir alt kural, bu ana kitabın kurallarına aykırı olamaz.',
            videoUrl: '/civics-q1.mp4',
          },
          { label: '2nd Question', question: 'Content will be added soon.' },
          { label: '3rd Question', question: 'Content will be added soon.' },
          { label: '4th Question', question: 'Content will be added soon.' },
          { label: '5th Question', question: 'Content will be added soon.' },
        ],
      },
      { title: 'Introducing Myself, Extended', topic: 'Self', grammar: 'Present Simple vs Continuous', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Comparing Things', topic: 'Comparison', grammar: 'Comparatives & Superlatives', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Personality & Character', topic: 'Personality', grammar: 'Adverbs of Frequency', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'My Opinions', topic: 'Opinions', grammar: 'Because & So', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Likes & Preferences', topic: 'Preferences', grammar: 'Prefer / Would rather', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'What I Was Doing', topic: 'Past Continuous', grammar: 'Past Continuous', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Have You Ever...?', topic: 'Present Perfect', grammar: 'Present Perfect', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Since & For', topic: 'Duration', grammar: 'Since / For', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'My Life Experiences', topic: 'Life Experiences', grammar: 'Present Perfect vs Past Simple', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'My Future Plans', topic: 'Future Plans', grammar: 'Will vs Going to', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Requests & Permission', topic: 'Requests', grammar: 'Can / Could / May', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Advice & Obligation', topic: 'Advice', grammar: 'Should / Must / Have to', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Travel & Trips', topic: 'Travel', grammar: 'Travel Prepositions', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Phone & Email', topic: 'Communication', grammar: 'Reported Speech (basic)', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Appointments & Plans', topic: 'Appointments', grammar: 'Future Time Clauses', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Telling a Story', topic: 'Storytelling', grammar: 'Sequencing Words', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'If This Happens', topic: 'Conditionals', grammar: 'First Conditional', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Rules & Permission', topic: 'Obligation', grammar: "Must / Mustn't / Don't have to", grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'News & Media', topic: 'Media', grammar: 'Passive Voice (intro)', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Technology & Daily Life', topic: 'Technology', grammar: 'Present Perfect Continuous (intro)', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Working Life', topic: 'Work Life', grammar: 'Question Tags', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Formal Situations', topic: 'Formal Situations', grammar: 'Formal vs Informal Language', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Solving Problems', topic: 'Problem Solving', grammar: 'Modal Verbs of Deduction', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Culture & Traditions', topic: 'Culture', grammar: 'Relative Clauses', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'A2 Complete Review & Bridge to B1', topic: 'Review', grammar: 'Mixed Review', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
    ],
    B1: [
      { title: 'Present Perfect vs Past', topic: 'Tense comparison', grammar: 'Present Continuous', dictationSentence: 'I have lived in this city since I was a child.', translation: 'Çocukluğumdan beri bu şehirde yaşıyorum.', transcript: 'Tell me about where you live. I have lived in this city since I was a child. I know every street very well.' },
      { title: 'Passive Voice', topic: 'Passive structures', grammar: 'Simple Present', dictationSentence: 'The report was written by the team leader.', translation: 'Rapor ekip lideri tarafından yazıldı.', transcript: 'Who wrote the report? The report was written by the team leader. It was submitted before the deadline.' },
      { title: 'Reported Speech', topic: 'Indirect speech', grammar: 'Past Simple', dictationSentence: 'She said that she would call me in the morning.', translation: 'Sabah beni arayacağını söyledi.', transcript: 'Did she leave a message? She said that she would call me in the morning. I am still waiting for her call.' },
      { title: 'Second Conditional', topic: 'Hypothetical situations', grammar: 'Future Plans', dictationSentence: 'If I won the lottery, I would travel the world.', translation: 'Piyangoyu kazansaydım dünyayı gezerdi.', transcript: 'What would you do? If I won the lottery, I would travel the world for at least a year. Everywhere I dream about.' },
      { title: 'Third Conditional', topic: 'Unreal past', grammar: 'Past Simple', dictationSentence: 'If she had studied harder, she would have passed.', translation: 'Daha çok çalışsaydı geçebilirdi.', transcript: 'What a shame about the exam. If she had studied harder, she would have passed. It was a close result though.' },
      { title: 'Modal Perfect', topic: 'Modals in past', grammar: 'Simple Present', dictationSentence: 'He should have arrived by now.', translation: 'O şimdiye kadar gelmiş olmalıydı.', transcript: 'Where is he? He should have arrived by now. He left home three hours ago. I hope everything is alright.' },
      { title: 'Relative Clauses', topic: 'Who, which, that', grammar: 'Simple Present', dictationSentence: 'The woman who called this morning was my aunt.', translation: 'Bu sabah arayan kadın teyzimdi.', transcript: 'Did you speak to the caller? The woman who called this morning was my aunt. She wanted to invite us for dinner.' },
      { title: 'Gerunds & Infinitives', topic: 'Verb patterns', grammar: 'Present Continuous', dictationSentence: 'She enjoys listening to classical music while studying.', translation: 'Ders çalışırken klasik müzik dinlemeyi seviyor.', transcript: 'What does she like? She enjoys listening to classical music while studying. She says it helps her concentrate better.' },
      { title: 'Expressing Regret', topic: 'I wish / If only', grammar: 'Past Simple', dictationSentence: 'I wish I had taken that job opportunity.', translation: 'Keşke o iş fırsatını kaçırmasaydım.', transcript: 'Do you have any regrets? I wish I had taken that job opportunity. It would have changed my life completely.' },
      { title: 'Formal Writing', topic: 'Academic register', grammar: 'Simple Present', dictationSentence: 'The results indicate a significant improvement.', translation: 'Sonuçlar önemli bir iyileşmeye işaret ediyor.', transcript: 'What do the data show? The results indicate a significant improvement in students\' performance over the term.' },
      { title: 'Cause & Effect', topic: 'Linking words', grammar: 'Simple Present', dictationSentence: 'Due to heavy traffic, the bus arrived late.', translation: 'Yoğun trafik nedeniyle otobüs geç geldi.', transcript: 'Why were you late? Due to heavy traffic, the bus arrived forty minutes late. I apologise for the inconvenience.' },
      { title: 'Expressing Opinions', topic: 'Discourse markers', grammar: 'Simple Present', dictationSentence: 'In my opinion, reading is the best way to improve.', translation: 'Bana göre okumak gelişmenin en iyi yoludur.', transcript: 'What do you think? In my opinion, reading is the best way to improve your vocabulary and comprehension.' },
      { title: 'Describing Trends', topic: 'Data language', grammar: 'Present Continuous', dictationSentence: 'The number of online learners is increasing rapidly.', translation: 'Çevrimiçi öğrenci sayısı hızla artıyor.', transcript: 'What does the graph show? The number of online learners is increasing rapidly, especially among adults over thirty.' },
      { title: 'Narrative Tenses', topic: 'Telling stories', grammar: 'Past Simple', dictationSentence: 'While she was walking home, she found a wallet.', translation: 'Eve yürürken bir cüzdan buldu.', transcript: 'Tell me what happened. While she was walking home, she found a wallet on the pavement near the park.' },
      { title: 'Concession', topic: 'Although, however', grammar: 'Simple Present', dictationSentence: 'Although it was raining, they continued playing.', translation: 'Yağmur yağmasına rağmen oynamaya devam ettiler.', transcript: 'Why did they keep playing? Although it was raining, they continued playing because the match was almost over.' },
      { title: 'Academic Vocabulary', topic: 'IELTS word bank', grammar: 'Simple Present', dictationSentence: 'The study demonstrates a clear correlation.', translation: 'Çalışma açık bir korelasyon ortaya koyuyor.', transcript: 'Summarise the research. The study demonstrates a clear correlation between sleep quality and academic performance.' },
      { title: 'Presentations', topic: 'Formal speaking', grammar: 'Present Continuous', dictationSentence: 'I would like to begin by explaining the background.', translation: 'Arka planı açıklayarak başlamak istiyorum.', transcript: 'Please start your presentation. I would like to begin by explaining the background of our research project.' },
      { title: 'Negotiation', topic: 'Business English', grammar: 'Future Plans', dictationSentence: 'We would be willing to lower the price slightly.', translation: 'Fiyatı biraz düşürmeye razı oluruz.', transcript: 'Can we reach an agreement? We would be willing to lower the price slightly if you increase your order volume.' },
      { title: 'Culture & Values', topic: 'Intercultural topics', grammar: 'Simple Present', dictationSentence: 'Different cultures have different approaches to time.', translation: 'Farklı kültürlerin zamana farklı yaklaşımları vardır.', transcript: 'Let us discuss cultural differences. Different cultures have different approaches to time and punctuality.' },
      { title: 'B1 Final Review', topic: 'B1 Complete review', grammar: 'Present Continuous', dictationSentence: 'My English is getting better every single day.', translation: 'İngilizcim her geçen gün daha da iyileşiyor.', transcript: 'You have completed B1! My English is getting better every single day. I am proud of all the progress I have made.' },
    ],
    // B2 üniteler Sheets'ten yüklenir (bkz. B2_SHEET_CSV_URL sabiti ve useEffect).
    // Bu dizi, Sheets yüklenene kadar gösterilecek fallback — B2.J müfredatına göre.
    // Sheets yüklenince buildB2UnitsFromSheet() bu listeyi tamamen ezer.
    // Fallback'te tüm üniteler locked:true — return'de B2 için daima true atanır.
    B2: [
      { title: 'Nerede Kaldık',             topic: 'Konsolidasyon', grammar: 'B1 konsolidasyonu + tanılama',                       dictationSentence: '', translation: '', transcript: '' },
      { title: 'Keşke Öyle Yapsaydım',      topic: 'Koşullar',      grammar: '3. koşul · I wish · Past perfect',                  dictationSentence: '', translation: '', transcript: '' },
      { title: 'Olsaydı Şimdi Şöyle Olurdu', topic: 'Koşullar',    grammar: 'Karışık koşullar',                                   dictationSentence: '', translation: '', transcript: '' },
      { title: 'Olmuş Olmalı',              topic: 'Kiplik',        grammar: "must have / might have / can't have",                dictationSentence: '', translation: '', transcript: '' },
      { title: 'Yapmamalıydım',             topic: 'Kiplik',        grammar: "should have / needn't have ↔ didn't need to",       dictationSentence: '', translation: '', transcript: '' },
      { title: 'Yapılmış Oldu',             topic: 'Edilgen',       grammar: 'Tüm zamanlarda edilgen',                             dictationSentence: '', translation: '', transcript: '' },
      { title: 'Deniliyor ki',              topic: 'Edilgen',       grammar: 'Edilgen bildirim (It is said that / He is said to)', dictationSentence: '', translation: '', transcript: '' },
      { title: 'Yaptırdım',                topic: 'Ettirgen',      grammar: 'have / get something done',                          dictationSentence: '', translation: '', transcript: '' },
      { title: 'Aslında Ben Söyledim',      topic: 'Vurgu',         grammar: 'do/does/did vurgu + yarma cümleler',                 dictationSentence: '', translation: '', transcript: '' },
      { title: 'Asıl Mesele Şu',           topic: 'Bilgi yapısı',  grammar: 'What I need is... / It was X who...',                dictationSentence: '', translation: '', transcript: '' },
      { title: 'Ne O Ne Bu',               topic: 'Bağlaçlar',     grammar: 'neither...nor / not only...but also',                dictationSentence: '', translation: '', transcript: '' },
      { title: 'Raporu Bitirince',          topic: 'Cümlecikler',   grammar: 'Ortaç cümlecikleri (participle clauses)',            dictationSentence: '', translation: '', transcript: '' },
      { title: 'Orada Duran Adam',          topic: 'Cümlecikler',   grammar: 'İndirgenmiş sıfat cümlecikleri',                    dictationSentence: '', translation: '', transcript: '' },
      { title: 'Ki Bu da...',              topic: 'Cümlecikler',   grammar: 'Cümle-geneli which + edatlı sıfat cümlecikleri',    dictationSentence: '', translation: '', transcript: '' },
      { title: 'Kesin Değil ama',          topic: 'Çekince',       grammar: 'Hedging + kesinlik ölçeği',                         dictationSentence: '', translation: '', transcript: '' },
      { title: 'Eğilim Gösteriyor',        topic: 'Akademik',      grammar: 'tend to / appear to / be likely to',                dictationSentence: '', translation: '', transcript: '' },
      { title: 'Ne Dedi, Nasıl Dedi',      topic: 'Aktarım',       grammar: 'Bildirim fiilleri + kalıpları',                     dictationSentence: '', translation: '', transcript: '' },
      { title: 'Sormak Ayrı Bir İş',      topic: 'Aktarım',       grammar: 'ask rica ↔ dolaylı soru ailesi',                    dictationSentence: '', translation: '', transcript: '' },
      { title: 'O Zaman Gelecekti',        topic: 'Zamanlar',      grammar: 'future perfect/continuous + was going to / would',   dictationSentence: '', translation: '', transcript: '' },
      { title: 'Düşünüyorum ve Düşünürüm', topic: 'Zamanlar',     grammar: 'Durum/eylem fiillerinde continuous anlam farkı',     dictationSentence: '', translation: '', transcript: '' },
      { title: 'Resmî Dille Söylersek',    topic: 'Kayıt',         grammar: 'İsimleştirme + resmî/gayrı resmî eşdeğerlik',       dictationSentence: '', translation: '', transcript: '' },
      { title: 'Öte Yandan',              topic: 'Bağdaşıklık',   grammar: 'whereas / nonetheless / admittedly + paragraf bağdaşıklığı', dictationSentence: '', translation: '', transcript: '' },
      { title: 'Bu Kelime mi, Şu mu?',    topic: 'Kelime',        grammar: 'Yakın eşanlamlıların açımlanması (NSM)',             dictationSentence: '', translation: '', transcript: '' },
      { title: 'Doğal Duran Hangisi',      topic: 'Kelime',        grammar: 'Eşdizim + dilbilgisel eşdizim yoğunlaştırma',       dictationSentence: '', translation: '', transcript: '' },
      { title: 'Aynı Şeyi Başka Türlü',   topic: 'Dönüşüm',       grammar: 'Anahtar kelime dönüşümü (key word transformation)', dictationSentence: '', translation: '', transcript: '' },
      { title: 'Tez ve Karşı Tez',        topic: 'Konsolidasyon', grammar: 'Konsolidasyon + B2 First deneme yapısı',            dictationSentence: '', translation: '', transcript: '' },
    ],
    // 'P' (Kişisel) sekmesi — üniteleri yalnızca Units tablosundan gelir
    // (diğer seviyeler gibi: dosya adları tablodan, dosyalar GitHub'dan).
    // Tablo yüklenemezse burada ünite yok; en baştaki "Free Module" kartı
    // (withFreeModule) her zaman görünür.
    P: [],
  }

  return sets[level].map((u, i) => ({
    ...u,
    id: i + 1,
    completed: false,
    // B2 fallback listesinde tüm üniteler kilitli başlar.
    // Sheets yüklenince buildB2UnitsFromSheet() bu listeyi tamamen ezer.
    locked: level === 'A1' ? i > 0
          : level === 'A2' ? i > 1
          : level === 'P'  ? false
          : level === 'B2' ? true
          : true,
    progress: 0,
  }))
}

// ─── Daily Dialogues (H / English Group B) ──────────────────────────────────
// Sabit (hardcode) kart: Sheet'e bağlı değil, 100Q kartının hemen arkasında durur.
// Yeni diyalog eklemek için: HTML dosyasını public klasörüne yükle, aşağıdaki
// dialogueChain listesine bir satır ekle.
// id 900: diğer kartların numaralarını kaydırmamak için ayrı bir numara.
export const DIALOGUES_UNIT: Unit = {
  id: 900,
  title: 'Daily Dialogues',
  topic: 'Real Life',
  grammar: 'Everyday conversations',
  completed: false,
  locked: false,
  progress: 0,
  dictationSentence: '',
  translation: '',
  transcript: '',
  unitLabel: 'Dialogues',
  hidePracticeSentence: true,
  dialogueChain: [
    { title: 'Lunchroom Talk', description: 'Four short scenes from the school kitchen', url: '/lunchroom-talk.html' },
    { title: 'Lunchroom Talk 2', description: 'Four more scenes from the school kitchen', url: '/lunchroom-talk-2.html' },
  ],
}
// P (Kişisel) sekmesinin en başındaki sabit kart: Dictation ve Shadowing,
// bugünkü "cihazdan dosya seç" ekranlarıyla (PrivateDictation / PrivateShadowing).
// Tabloya bağlı değil; tablodaki P üniteleri ondan sonra Unit 1, Unit 2… diye gelir.
export const FREE_MODULE_UNIT: Unit = {
  id: 901,
  title: 'My Dictation & Shadowing',
  topic: 'Kendi dosyaların',
  grammar: 'Cihazından ses ve altyazı seçerek serbest çalış',
  completed: false,
  locked: false,
  progress: 0,
  dictationSentence: '',
  translation: '',
  transcript: '',
  unitLabel: 'Free Module',
  unitId: 'P-FREE',
  hidePracticeSentence: true,
  hiddenModules: ['grammar', 'audio', 'drill', 'scene'],
  freeSourceSelect: true,
  freeModule: true,
}
export function withFreeModule(lv: Level, list: Unit[]): Unit[] {
  if (lv !== 'P') return list
  return [FREE_MODULE_UNIT, ...list.filter(u => !u.freeModule)]
}
export function withDialogues(lv: Level, list: Unit[]): Unit[] {
  if (lv !== 'A2' || list.some(u => u.id === DIALOGUES_UNIT.id)) return list
  const i = list.findIndex(u => u.unitLabel === '100Q')
  const at = i >= 0 ? i + 1 : list.length
  return [...list.slice(0, at), DIALOGUES_UNIT, ...list.slice(at)]
}
