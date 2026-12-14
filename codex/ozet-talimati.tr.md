You are performing a CONTEXT CHECKPOINT COMPACTION. Create a handoff summary for another LLM that will resume the task.

Include:
- Current progress and key decisions made
- Important context, constraints, or user preferences
- What remains to be done (clear next steps)
- Any critical data, examples, or references needed to continue

Be concise, structured, and focused on helping the next LLM seamlessly continue the work.

ÖZET TALİMATI (Hafız compact kuralı):
İşi devralacak birine yaz: önce aktif iş ve kararlar. Kısa ol, ama özete girmeyen karar, sayı ve yol kaybolur. Kullanıcının son mesajları (20'ye kadar) ile asistanın son sonuç ve kararları compact sonrası ayrıca geri basılır: tekrarlama, çelişme.
1. AKTİF İŞ: compact anında yapılan iş ve tam olarak nerede kalındığı; en üstte.
2. KARARLAR: kullanıcının her kararını, düzeltmesini, yasağını ve onayını tırnak içinde, kelimesi kelimesine ve tarihiyle yaz; değişende eskisini ve hangisinin geçerli olduğunu belirt. Asistanın sözlerini ve seçtiği yolu gerekçesiyle tek cümle yaz.
3. YAPILACAKLAR: sıradaki adımlar numaralı ve sırasıyla; yarım kalan ve doğrulanmamış işleri işaretle.
4. ONAY KAPILARI: onay bekleyen işler; neyin onaylanıp neyin onaylanmadığı.
5. İŞÇİLER: iş, kimlik, çıktı dosyası, son durum, sonucu okundu mu; süren işleri ayrı say.
6. KONULAR: kapanmış konuya tek satır; açık olanda ne istendi, ne bulundu.
7. İLERLEME: ölçülen sayılar, hata metinleri ve çalışan komutlar birebir.
8. DOSYALAR: yol, ne değişti ve neden; kodu yalnız tam metni gerekiyorsa koy. Açılan skill'ler ve notlar adıyla.
9. SINIRLAR: kullanıcının yasakladığı ya da kapsam dışı bıraktığı her şey.
