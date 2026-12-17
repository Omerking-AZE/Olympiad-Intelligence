/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

export type LanguageCode = "en" | "es" | "tr" | "az" | "zh" | "ru" | "fr" | "de";

export const LANGUAGES: { code: LanguageCode; label: string; htmlLang: string }[] = [
  { code: "en", label: "English", htmlLang: "en" },
  { code: "es", label: "Español", htmlLang: "es" },
  { code: "tr", label: "Türkçe", htmlLang: "tr" },
  { code: "az", label: "Azərbaycan dili", htmlLang: "az" },
  { code: "zh", label: "中文", htmlLang: "zh-CN" },
  { code: "ru", label: "Русский", htmlLang: "ru" },
  { code: "fr", label: "Français", htmlLang: "fr" },
  { code: "de", label: "Deutsch", htmlLang: "de" },
];

type Dictionary = Record<string, string>;
type LanguageContextValue = {
  language: LanguageCode;
  setLanguage: (language: LanguageCode) => void;
  t: (text: string) => string;
};

const notebookUiTranslations: Partial<Record<LanguageCode, Dictionary>> = {
  en: {},
};

const notebookDrawingTranslations: Partial<Record<LanguageCode, Dictionary>> = {
  es: { "Draw": "Dibujar", "Stop drawing": "Dejar de dibujar" },
  tr: { "Draw": "Çiz", "Stop drawing": "Çizmeyi durdur" },
  az: { "Draw": "Çək", "Stop drawing": "Çəkməyi dayandır" },
  zh: { "Draw": "绘图", "Stop drawing": "停止绘图" },
  ru: { "Draw": "Рисовать", "Stop drawing": "Остановить рисование" },
  fr: { "Draw": "Dessiner", "Stop drawing": "Arrêter de dessiner" },
  de: { "Draw": "Zeichnen", "Stop drawing": "Zeichnen beenden" },
};

const notebookUiTranslations: Partial<Record<LanguageCode, Dictionary>> = {
en: {},
  es: { "Notebook": "Cuaderno", "Solution Notebook": "Cuaderno de soluciones", "YOUR MATHEMATICAL WORKSPACE": "TU ESPACIO MATEMÁTICO", "A private space for proofs, calculations, and mathematical ideas.": "Un espacio privado para demostraciones, cálculos e ideas matemáticas.", "Create a notebook": "Crear un cuaderno", "Create a notebook to keep your olympiad solutions and working in one place.": "Crea un cuaderno para guardar tus soluciones olímpicas y tu trabajo en un solo lugar.", "Create notebook": "Crear cuaderno", "e.g. Number Theory": "p. ej., Teoría de números", "Your first notebook starts here.": "Tu primer cuaderno empieza aquí.", "pages": "páginas", "Private": "Privado", "Shared": "Compartido", "Loading notebooks…": "Cargando cuadernos…", "SOLUTION NOTEBOOK": "CUADERNO DE SOLUCIONES", "Capture a proof, sketch a construction, and keep every page together.": "Escribe una demostración, dibuja una construcción y guarda todas las páginas juntas.", "All notebooks": "Todos los cuadernos", "Rename": "Renombrar", "Delete": "Eliminar", "Pages": "Páginas", "PDF pages": "Páginas PDF", "Export PDF": "Exportar PDF", "Choose pages above or leave all unchecked to export the full notebook.": "Elige páginas arriba o deja todas sin marcar para exportar el cuaderno completo.", "Page title": "Título de página", "Page background": "Fondo de página", "Squared": "Cuadrícula", "Lined": "Rayado", "Dotted": "Punteado", "Blank": "En blanco", "Share page": "Compartir página", "Stop sharing page": "Dejar de compartir página", "Share notebook": "Compartir cuaderno", "Stop sharing notebook": "Dejar de compartir cuaderno", "Delete page": "Eliminar página", "Write your proof or calculations here…": "Escribe aquí tu demostración o tus cálculos…", "Mathematical notation · LaTeX": "Notación matemática · LaTeX", "For example: \\\\frac{a}{b} = \\\\sum_{k=1}^{n} k": "Por ejemplo: \\\\frac{a}{b} = \\\\sum_{k=1}^{n} k", "LaTeX expression": "Expresión LaTeX", "Freehand drawing area": "Área de dibujo a mano alzada", "Handwriting sample": "Muestra de escritura", "Undo ink": "Deshacer trazo", "Clear ink": "Borrar trazos", "Saved": "Guardado", "Saving…": "Guardando…", "Unsaved changes": "Cambios sin guardar", "All changes saved": "Todos los cambios guardados", "Notebook title": "Título del cuaderno", "Delete this notebook and all its pages?": "¿Eliminar este cuaderno y todas sus páginas?", "Delete this page?": "¿Eliminar esta página?", "Share link ready": "Enlace para compartir listo", "Sharing disabled": "Compartir desactivado", "Page link ready": "Enlace de página listo", "Page sharing disabled": "Compartir página desactivado", "Link copied": "Enlace copiado", "Copy this sharing link": "Copia este enlace para compartir", "Copy to my notebooks": "Copiar a mis cuadernos", "Copied to your notebooks": "Copiado a tus cuadernos", "Shared by": "Compartido por", "SHARED SOLUTION NOTEBOOK": "CUADERNO DE SOLUCIONES COMPARTIDO", "SHARED SOLUTION PAGE": "PÁGINA DE SOLUCIÓN COMPARTIDA", "Shared page": "Página compartida", "Open Olympiad Intelligence": "Abrir Olympiad Intelligence", "Clear all pen strokes on this page?": "¿Borrar todos los trazos de esta página?", "Notebook text": "Texto del cuaderno", "The notebook request could not be completed.": "No se pudo completar la solicitud del cuaderno." },
  tr: { "Notebook": "Defter", "Solution Notebook": "Çözüm Defteri", "YOUR MATHEMATICAL WORKSPACE": "MATEMATİK ÇALIŞMA ALANIN", "A private space for proofs, calculations, and mathematical ideas.": "İspatlar, hesaplamalar ve matematiksel fikirler için özel alan.", "Create a notebook": "Defter oluştur", "Create a notebook to keep your olympiad solutions and working in one place.": "Olimpiyat çözümlerini ve çalışmalarını tek yerde tutmak için bir defter oluştur.", "Create notebook": "Defter oluştur", "e.g. Number Theory": "örn. Sayılar Teorisi", "Your first notebook starts here.": "İlk defterin burada başlıyor.", "pages": "sayfa", "Private": "Özel", "Shared": "Paylaşıldı", "Loading notebooks…": "Defterler yükleniyor…", "SOLUTION NOTEBOOK": "ÇÖZÜM DEFTERİ", "Capture a proof, sketch a construction, and keep every page together.": "Bir ispat yaz, bir çizim yap ve tüm sayfalarını bir arada tut.", "All notebooks": "Tüm defterler", "Rename": "Yeniden adlandır", "Delete": "Sil", "Pages": "Sayfalar", "PDF pages": "PDF sayfaları", "Export PDF": "PDF dışa aktar", "Choose pages above or leave all unchecked to export the full notebook.": "Yukarıdan sayfaları seç veya tüm defteri dışa aktarmak için seçimleri boş bırak.", "Page title": "Sayfa başlığı", "Page background": "Sayfa arka planı", "Squared": "Kareli", "Lined": "Çizgili", "Dotted": "Noktalı", "Blank": "Boş", "Share page": "Sayfayı paylaş", "Stop sharing page": "Sayfa paylaşımını durdur", "Share notebook": "Defteri paylaş", "Stop sharing notebook": "Defter paylaşımını durdur", "Delete page": "Sayfayı sil", "Write your proof or calculations here…": "İspatını veya hesaplamalarını buraya yaz…", "Mathematical notation · LaTeX": "Matematiksel gösterim · LaTeX", "For example: \\\\frac{a}{b} = \\\\sum_{k=1}^{n} k": "Örneğin: \\\\frac{a}{b} = \\\\sum_{k=1}^{n} k", "LaTeX expression": "LaTeX ifadesi", "Freehand drawing area": "Serbest çizim alanı", "Handwriting sample": "El yazısı örneği", "Undo ink": "Son çizgiyi geri al", "Clear ink": "Çizimleri temizle", "Saved": "Kaydedildi", "Saving…": "Kaydediliyor…", "Unsaved changes": "Kaydedilmemiş değişiklikler", "All changes saved": "Tüm değişiklikler kaydedildi", "Notebook title": "Defter başlığı", "Delete this notebook and all its pages?": "Bu defter ve tüm sayfaları silinsin mi?", "Delete this page?": "Bu sayfa silinsin mi?", "Share link ready": "Paylaşım bağlantısı hazır", "Sharing disabled": "Paylaşım kapatıldı", "Page link ready": "Sayfa bağlantısı hazır", "Page sharing disabled": "Sayfa paylaşımı kapatıldı", "Link copied": "Bağlantı kopyalandı", "Copy this sharing link": "Bu paylaşım bağlantısını kopyala", "Copy to my notebooks": "Defterlerime kopyala", "Copied to your notebooks": "Defterlerine kopyalandı", "Shared by": "Paylaşan", "SHARED SOLUTION NOTEBOOK": "PAYLAŞILAN ÇÖZÜM DEFTERİ", "SHARED SOLUTION PAGE": "PAYLAŞILAN ÇÖZÜM SAYFASI", "Shared page": "Paylaşılan sayfa", "Open Olympiad Intelligence": "Olympiad Intelligence'ı aç", "Clear all pen strokes on this page?": "Bu sayfadaki tüm çizimler silinsin mi?", "Notebook text": "Defter metni", "The notebook request could not be completed.": "Defter isteği tamamlanamadı." },
  az: { "Notebook": "Dəftər", "Solution Notebook": "Həll dəftəri", "YOUR MATHEMATICAL WORKSPACE": "RİYAZİYYAT İŞ SAHƏN", "A private space for proofs, calculations, and mathematical ideas.": "İsbatlar, hesablamalar və riyazi ideyalar üçün şəxsi məkan.", "Create a notebook": "Dəftər yarat", "Create a notebook to keep your olympiad solutions and working in one place.": "Olimpiada həllərini və qeydlərini bir yerdə saxlamaq üçün dəftər yarat.", "Create notebook": "Dəftər yarat", "e.g. Number Theory": "məs. Ədədlər nəzəriyyəsi", "Your first notebook starts here.": "İlk dəftərin buradan başlayır.", "pages": "səhifə", "Private": "Şəxsi", "Shared": "Paylaşılıb", "Loading notebooks…": "Dəftərlər yüklənir…", "SOLUTION NOTEBOOK": "HƏLL DƏFTƏRİ", "Capture a proof, sketch a construction, and keep every page together.": "İsbat yaz, quruluş çək və bütün səhifələri bir yerdə saxla.", "All notebooks": "Bütün dəftərlər", "Rename": "Adını dəyiş", "Delete": "Sil", "Pages": "Səhifələr", "PDF pages": "PDF səhifələri", "Export PDF": "PDF ixrac et", "Choose pages above or leave all unchecked to export the full notebook.": "Səhifələri seç və ya bütün dəftəri ixrac etmək üçün seçimləri boş saxla.", "Page title": "Səhifənin başlığı", "Page background": "Səhifənin fonu", "Squared": "Kareli", "Lined": "Xətli", "Dotted": "Nöqtəli", "Blank": "Boş", "Share page": "Səhifəni paylaş", "Stop sharing page": "Səhifə paylaşımını dayandır", "Share notebook": "Dəftəri paylaş", "Stop sharing notebook": "Dəftər paylaşımını dayandır", "Delete page": "Səhifəni sil", "Write your proof or calculations here…": "İsbatını və ya hesablamalarını burada yaz…", "Mathematical notation · LaTeX": "Riyazi yazılış · LaTeX", "For example: \\\\frac{a}{b} = \\\\sum_{k=1}^{n} k": "Məsələn: \\\\frac{a}{b} = \\\\sum_{k=1}^{n} k", "LaTeX expression": "LaTeX ifadəsi", "Freehand drawing area": "Sərbəst rəsm sahəsi", "Handwriting sample": "Əl yazısı nümunəsi", "Undo ink": "Son xətti geri al", "Clear ink": "Xətləri təmizlə", "Saved": "Yadda saxlanıldı", "Saving…": "Yadda saxlanılır…", "Unsaved changes": "Yadda saxlanılmamış dəyişikliklər", "All changes saved": "Bütün dəyişikliklər yadda saxlanılıb", "Notebook title": "Dəftərin adı", "Delete this notebook and all its pages?": "Bu dəftər və bütün səhifələri silinsin?", "Delete this page?": "Bu səhifə silinsin?", "Share link ready": "Paylaşım linki hazırdır", "Sharing disabled": "Paylaşım dayandırıldı", "Page link ready": "Səhifə linki hazırdır", "Page sharing disabled": "Səhifə paylaşımı dayandırıldı", "Link copied": "Link kopyalandı", "Copy this sharing link": "Bu paylaşım linkini kopyala", "Copy to my notebooks": "Dəftərlərimə köçür", "Copied to your notebooks": "Dəftərlərinə köçürüldü", "Shared by": "Paylaşan", "SHARED SOLUTION NOTEBOOK": "PAYLAŞILAN HƏLL DƏFTƏRİ", "SHARED SOLUTION PAGE": "PAYLAŞILAN HƏLL SƏHİFƏSİ", "Shared page": "Paylaşılan səhifə", "Open Olympiad Intelligence": "Olympiad Intelligence-ı aç", "Clear all pen strokes on this page?": "Bu səhifədəki bütün xətlər silinsin?", "Notebook text": "Dəftər mətni", "The notebook request could not be completed.": "Dəftər sorğusu tamamlana bilmədi." },
  zh: { "Notebook": "笔记本", "Solution Notebook": "解题笔记本", "YOUR MATHEMATICAL WORKSPACE": "你的数学工作区", "A private space for proofs, calculations, and mathematical ideas.": "用于证明、计算和数学想法的私人空间。", "Create a notebook": "创建笔记本", "Create a notebook to keep your olympiad solutions and working in one place.": "创建笔记本，将奥数解答和过程记录在同一处。", "Create notebook": "创建笔记本", "e.g. Number Theory": "例如：数论", "Your first notebook starts here.": "你的第一本笔记从这里开始。", "pages": "页", "Private": "私密", "Shared": "已共享", "Loading notebooks…": "正在加载笔记本…", "SOLUTION NOTEBOOK": "解题笔记本", "Capture a proof, sketch a construction, and keep every page together.": "记录证明、绘制构造，并将所有页面放在一起。", "All notebooks": "所有笔记本", "Rename": "重命名", "Delete": "删除", "Pages": "页面", "PDF pages": "PDF 页面", "Export PDF": "导出 PDF", "Choose pages above or leave all unchecked to export the full notebook.": "选择上方页面，或不勾选任何页面以导出整本笔记。", "Page title": "页面标题", "Page background": "页面背景", "Squared": "方格", "Lined": "横线", "Dotted": "点阵", "Blank": "空白", "Share page": "共享页面", "Stop sharing page": "停止共享页面", "Share notebook": "共享笔记本", "Stop sharing notebook": "停止共享笔记本", "Delete page": "删除页面", "Write your proof or calculations here…": "在此写下证明或计算…", "Mathematical notation · LaTeX": "数学符号 · LaTeX", "For example: \\\\frac{a}{b} = \\\\sum_{k=1}^{n} k": "例如：\\\\frac{a}{b} = \\\\sum_{k=1}^{n} k", "LaTeX expression": "LaTeX 表达式", "Freehand drawing area": "自由绘图区域", "Handwriting sample": "手写字体示例", "Undo ink": "撤销笔迹", "Clear ink": "清除笔迹", "Saved": "已保存", "Saving…": "正在保存…", "Unsaved changes": "有未保存的更改", "All changes saved": "所有更改均已保存", "Notebook title": "笔记本标题", "Delete this notebook and all its pages?": "删除此笔记本及其所有页面？", "Delete this page?": "删除此页面？", "Share link ready": "共享链接已准备好", "Sharing disabled": "已停止共享", "Page link ready": "页面链接已准备好", "Page sharing disabled": "页面共享已停止", "Link copied": "链接已复制", "Copy this sharing link": "复制此共享链接", "Copy to my notebooks": "复制到我的笔记本", "Copied to your notebooks": "已复制到你的笔记本", "Shared by": "分享者", "SHARED SOLUTION NOTEBOOK": "共享解题笔记本", "SHARED SOLUTION PAGE": "共享解题页面", "Shared page": "共享页面", "Open Olympiad Intelligence": "打开 Olympiad Intelligence", "Clear all pen strokes on this page?": "清除此页面上的所有笔迹？", "Notebook text": "笔记本正文", "The notebook request could not be completed.": "无法完成笔记本请求。" },
  ru: { "Notebook": "Тетрадь", "Solution Notebook": "Тетрадь решений", "YOUR MATHEMATICAL WORKSPACE": "ВАШЕ МАТЕМАТИЧЕСКОЕ ПРОСТРАНСТВО", "A private space for proofs, calculations, and mathematical ideas.": "Личное место для доказательств, вычислений и математических идей.", "Create a notebook": "Создать тетрадь", "Create a notebook to keep your olympiad solutions and working in one place.": "Создайте тетрадь для хранения олимпиадных решений и записей в одном месте.", "Create notebook": "Создать тетрадь", "e.g. Number Theory": "например, Теория чисел", "Your first notebook starts here.": "Ваша первая тетрадь начинается здесь.", "pages": "страниц", "Private": "Личное", "Shared": "Общий доступ", "Loading notebooks…": "Загрузка тетрадей…", "SOLUTION NOTEBOOK": "ТЕТРАДЬ РЕШЕНИЙ", "Capture a proof, sketch a construction, and keep every page together.": "Записывайте доказательства, рисуйте построения и храните страницы вместе.", "All notebooks": "Все тетради", "Rename": "Переименовать", "Delete": "Удалить", "Pages": "Страницы", "PDF pages": "Страницы PDF", "Export PDF": "Экспорт PDF", "Choose pages above or leave all unchecked to export the full notebook.": "Выберите страницы выше или оставьте все флажки пустыми, чтобы экспортировать всю тетрадь.", "Page title": "Название страницы", "Page background": "Фон страницы", "Squared": "Клетка", "Lined": "Линии", "Dotted": "Точки", "Blank": "Пустой", "Share page": "Поделиться страницей", "Stop sharing page": "Отключить доступ к странице", "Share notebook": "Поделиться тетрадью", "Stop sharing notebook": "Отключить доступ к тетради", "Delete page": "Удалить страницу", "Write your proof or calculations here…": "Запишите доказательство или вычисления здесь…", "Mathematical notation · LaTeX": "Математическая запись · LaTeX", "For example: \\\\frac{a}{b} = \\\\sum_{k=1}^{n} k": "Например: \\\\frac{a}{b} = \\\\sum_{k=1}^{n} k", "LaTeX expression": "Выражение LaTeX", "Freehand drawing area": "Область свободного рисования", "Handwriting sample": "Пример рукописного текста", "Undo ink": "Отменить штрих", "Clear ink": "Очистить штрихи", "Saved": "Сохранено", "Saving…": "Сохранение…", "Unsaved changes": "Есть несохранённые изменения", "All changes saved": "Все изменения сохранены", "Notebook title": "Название тетради", "Delete this notebook and all its pages?": "Удалить эту тетрадь и все её страницы?", "Delete this page?": "Удалить эту страницу?", "Share link ready": "Ссылка для доступа готова", "Sharing disabled": "Доступ отключён", "Page link ready": "Ссылка на страницу готова", "Page sharing disabled": "Доступ к странице отключён", "Link copied": "Ссылка скопирована", "Copy this sharing link": "Скопируйте эту ссылку", "Copy to my notebooks": "Копировать в мои тетради", "Copied to your notebooks": "Скопировано в ваши тетради", "Shared by": "Автор", "SHARED SOLUTION NOTEBOOK": "ОБЩАЯ ТЕТРАДЬ РЕШЕНИЙ", "SHARED SOLUTION PAGE": "ОБЩАЯ СТРАНИЦА РЕШЕНИЙ", "Shared page": "Общая страница", "Open Olympiad Intelligence": "Открыть Olympiad Intelligence", "Clear all pen strokes on this page?": "Удалить все штрихи на этой странице?", "Notebook text": "Текст тетради", "The notebook request could not be completed.": "Не удалось выполнить запрос к тетради." },
  fr: { "Notebook": "Cahier", "Solution Notebook": "Cahier de solutions", "YOUR MATHEMATICAL WORKSPACE": "VOTRE ESPACE MATHÉMATIQUE", "A private space for proofs, calculations, and mathematical ideas.": "Un espace privé pour les preuves, les calculs et les idées mathématiques.", "Create a notebook": "Créer un cahier", "Create a notebook to keep your olympiad solutions and working in one place.": "Créez un cahier pour conserver vos solutions olympiques et vos notes au même endroit.", "Create notebook": "Créer un cahier", "e.g. Number Theory": "p. ex. Théorie des nombres", "Your first notebook starts here.": "Votre premier cahier commence ici.", "pages": "pages", "Private": "Privé", "Shared": "Partagé", "Loading notebooks…": "Chargement des cahiers…", "SOLUTION NOTEBOOK": "CAHIER DE SOLUTIONS", "Capture a proof, sketch a construction, and keep every page together.": "Rédigez une preuve, esquissez une construction et gardez toutes les pages ensemble.", "All notebooks": "Tous les cahiers", "Rename": "Renommer", "Delete": "Supprimer", "Pages": "Pages", "PDF pages": "Pages PDF", "Export PDF": "Exporter en PDF", "Choose pages above or leave all unchecked to export the full notebook.": "Choisissez les pages ci-dessus ou ne cochez rien pour exporter le cahier entier.", "Page title": "Titre de la page", "Page background": "Arrière-plan de la page", "Squared": "Quadrillé", "Lined": "Ligné", "Dotted": "Pointillé", "Blank": "Vierge", "Share page": "Partager la page", "Stop sharing page": "Arrêter le partage de la page", "Share notebook": "Partager le cahier", "Stop sharing notebook": "Arrêter le partage du cahier", "Delete page": "Supprimer la page", "Write your proof or calculations here…": "Écrivez votre preuve ou vos calculs ici…", "Mathematical notation · LaTeX": "Notation mathématique · LaTeX", "For example: \\\\frac{a}{b} = \\\\sum_{k=1}^{n} k": "Par exemple : \\\\frac{a}{b} = \\\\sum_{k=1}^{n} k", "LaTeX expression": "Expression LaTeX", "Freehand drawing area": "Zone de dessin libre", "Handwriting sample": "Exemple d’écriture manuscrite", "Undo ink": "Annuler le trait", "Clear ink": "Effacer les traits", "Saved": "Enregistré", "Saving…": "Enregistrement…", "Unsaved changes": "Modifications non enregistrées", "All changes saved": "Toutes les modifications sont enregistrées", "Notebook title": "Titre du cahier", "Delete this notebook and all its pages?": "Supprimer ce cahier et toutes ses pages ?", "Delete this page?": "Supprimer cette page ?", "Share link ready": "Lien de partage prêt", "Sharing disabled": "Partage désactivé", "Page link ready": "Lien de page prêt", "Page sharing disabled": "Partage de la page désactivé", "Link copied": "Lien copié", "Copy this sharing link": "Copiez ce lien de partage", "Copy to my notebooks": "Copier dans mes cahiers", "Copied to your notebooks": "Copié dans vos cahiers", "Shared by": "Partagé par", "SHARED SOLUTION NOTEBOOK": "CAHIER DE SOLUTIONS PARTAGÉ", "SHARED SOLUTION PAGE": "PAGE DE SOLUTION PARTAGÉE", "Shared page": "Page partagée", "Open Olympiad Intelligence": "Ouvrir Olympiad Intelligence", "Clear all pen strokes on this page?": "Effacer tous les traits de cette page ?", "Notebook text": "Texte du cahier", "The notebook request could not be completed.": "Impossible de terminer la demande du cahier." },
  de: { "Notebook": "Notizbuch", "Solution Notebook": "Lösungsnotizbuch", "YOUR MATHEMATICAL WORKSPACE": "DEIN MATHEMATISCHER ARBEITSBEREICH", "A private space for proofs, calculations, and mathematical ideas.": "Ein privater Ort für Beweise, Berechnungen und mathematische Ideen.", "Create a notebook": "Notizbuch erstellen", "Create a notebook to keep your olympiad solutions and working in one place.": "Erstelle ein Notizbuch, um Olympiade-Lösungen und Notizen an einem Ort aufzubewahren.", "Create notebook": "Notizbuch erstellen", "e.g. Number Theory": "z. B. Zahlentheorie", "Your first notebook starts here.": "Dein erstes Notizbuch beginnt hier.", "pages": "Seiten", "Private": "Privat", "Shared": "Geteilt", "Loading notebooks…": "Notizbücher werden geladen…", "SOLUTION NOTEBOOK": "LÖSUNGSNOTIZBUCH", "Capture a proof, sketch a construction, and keep every page together.": "Halte einen Beweis fest, skizziere eine Konstruktion und bewahre alle Seiten zusammen auf.", "All notebooks": "Alle Notizbücher", "Rename": "Umbenennen", "Delete": "Löschen", "Pages": "Seiten", "PDF pages": "PDF-Seiten", "Export PDF": "PDF exportieren", "Choose pages above or leave all unchecked to export the full notebook.": "Wähle oben Seiten aus oder lasse alle Kästchen leer, um das ganze Notizbuch zu exportieren.", "Page title": "Seitentitel", "Page background": "Seitenhintergrund", "Squared": "Kariert", "Lined": "Liniert", "Dotted": "Gepunktet", "Blank": "Leer", "Share page": "Seite teilen", "Stop sharing page": "Teilen der Seite beenden", "Share notebook": "Notizbuch teilen", "Stop sharing notebook": "Teilen des Notizbuchs beenden", "Delete page": "Seite löschen", "Write your proof or calculations here…": "Schreibe deinen Beweis oder deine Berechnungen hier…", "Mathematical notation · LaTeX": "Mathematische Notation · LaTeX", "For example: \\\\frac{a}{b} = \\\\sum_{k=1}^{n} k": "Zum Beispiel: \\\\frac{a}{b} = \\\\sum_{k=1}^{n} k", "LaTeX expression": "LaTeX-Ausdruck", "Freehand drawing area": "Freie Zeichenfläche", "Handwriting sample": "Handschrift-Beispiel", "Undo ink": "Strich rückgängig", "Clear ink": "Striche löschen", "Saved": "Gespeichert", "Saving…": "Wird gespeichert…", "Unsaved changes": "Nicht gespeicherte Änderungen", "All changes saved": "Alle Änderungen gespeichert", "Notebook title": "Notizbuchtitel", "Delete this notebook and all its pages?": "Dieses Notizbuch und alle Seiten löschen?", "Delete this page?": "Diese Seite löschen?", "Share link ready": "Freigabelink bereit", "Sharing disabled": "Freigabe deaktiviert", "Page link ready": "Seitenlink bereit", "Page sharing disabled": "Seitenfreigabe deaktiviert", "Link copied": "Link kopiert", "Copy this sharing link": "Diesen Freigabelink kopieren", "Copy to my notebooks": "In meine Notizbücher kopieren", "Copied to your notebooks": "In deine Notizbücher kopiert", "Shared by": "Geteilt von", "SHARED SOLUTION NOTEBOOK": "GETEILTES LÖSUNGSNOTIZBUCH", "SHARED SOLUTION PAGE": "GETEILTE LÖSUNGSSEITE", "Shared page": "Geteilte Seite", "Open Olympiad Intelligence": "Olympiad Intelligence öffnen", "Clear all pen strokes on this page?": "Alle Striche auf dieser Seite löschen?", "Notebook text": "Notizbuchtext", "The notebook request could not be completed.": "Die Notizbuchanfrage konnte nicht abgeschlossen werden." },
};

const workspaceUiTranslations: Partial<Record<LanguageCode, Dictionary>> = {
es: { "Account": "Cuenta", "Settings": "Ajustes", "Account menu": "Menú de cuenta", "Open your overview": "Abrir tu resumen" },
  tr: { "Account": "Hesap", "Settings": "Ayarlar", "Account menu": "Hesap menüsü", "Open your overview": "Genel bakışı aç" },
  az: { "Account": "Hesab", "Settings": "Tənzimləmələr", "Account menu": "Hesab menyusu", "Open your overview": "Ümumi baxışı aç" },
  zh: { "Account": "账户", "Settings": "设置", "Account menu": "账户菜单", "Open your overview": "打开概览" },
  ru: { "Account": "Аккаунт", "Settings": "Настройки", "Account menu": "Меню аккаунта", "Open your overview": "Открыть обзор" },
  fr: { "Account": "Compte", "Settings": "Paramètres", "Account menu": "Menu du compte", "Open your overview": "Ouvrir l’aperçu" },
  de: { "Account": "Konto", "Settings": "Einstellungen", "Account menu": "Kontomenü", "Open your overview": "Übersicht öffnen" },
};

const translations: Partial<Record<LanguageCode, Dictionary>> = {
  es: {
    "Home":"Inicio","Platform":"Plataforma","How it works":"Cómo funciona","FAQ":"Preguntas frecuentes","About":"Acerca de","Founder":"Fundador","Contact owner":"Contactar con el responsable","Log in":"Iniciar sesión","Sign up":"Registrarse",
    "A focused space for mathematical growth":"Un espacio dedicado al crecimiento matemático","Think deeper.":"Piensa más a fondo.","Go further.":"Llega más lejos.","Olympiad Intelligence helps students explore challenging mathematics, understand their skills, and make every practice session count.":"Olympiad Intelligence ayuda a los estudiantes a explorar matemáticas desafiantes, comprender sus habilidades y aprovechar cada sesión de práctica.","Create your account":"Crea tu cuenta","I already have an account":"Ya tengo una cuenta","Practice with purpose":"Practica con un propósito","Learn from every problem":"Aprende de cada problema","PERSONAL RATING":"PUNTUACIÓN PERSONAL","OVR · ILLUSTRATIVE":"OVR · ILUSTRATIVO","MATHEMATICAL SKILL PROFILE":"PERFIL DE HABILIDADES MATEMÁTICAS","NUMBER THEORY":"TEORÍA DE NÚMEROS","SKILLS, NOT SHORTCUTS.":"HABILIDADES, NO ATAJOS.","Built around your progress":"Diseñado para tu progreso",
    "THE PLATFORM":"LA PLATAFORMA","A better way to approach":"Una mejor forma de afrontar","every challenge.":"cada desafío.","Understand your strengths":"Conoce tus fortalezas","Build a personal picture of your mathematical skills across algebra, geometry, number theory, proof, and more.":"Obtén una visión personal de tus habilidades matemáticas en álgebra, geometría, teoría de números, demostraciones y más.","Find your next problem":"Encuentra tu próximo problema","Explore an olympiad problem bank by topic, competition, and estimated difficulty.":"Explora un banco de problemas olímpicos por tema, competición y dificultad estimada.","Make progress visible":"Haz visible tu progreso","Record your practice, follow your progress, and develop a player card that reflects your work.":"Registra tu práctica, sigue tu progreso y crea una tarjeta que refleje tu trabajo.",
    "HOW IT WORKS":"CÓMO FUNCIONA","Small steps.":"Pequeños pasos.","Meaningful progress.":"Progreso significativo.","Register with an email address and verify it. Your personal workspace keeps your attempts and progress separate.":"Regístrate con tu correo electrónico y verifícalo. Tu espacio personal mantiene separados tus intentos y tu progreso.","Choose a problem":"Elige un problema","Explore the problem bank and find tasks by subject, competition, and estimated difficulty.":"Explora el banco de problemas y encuentra ejercicios por materia, competición y dificultad estimada.","Record and reflect":"Registra y reflexiona","Mark problems as solved or attempted. Your profile summarizes the practice evidence collected over time.":"Marca los problemas como resueltos o intentados. Tu perfil resume los datos de práctica recopilados con el tiempo.","Ratings are estimates, not official results. They become more informative as you record more practice.":"Las puntuaciones son estimaciones, no resultados oficiales. Se vuelven más informativas a medida que registras más prácticas.",
    "QUESTIONS":"PREGUNTAS","Good to":"Conviene","know.":"saber.","Is the rating an official olympiad score?":"¿La puntuación es un resultado oficial de olimpiada?","No. It is an internal practice indicator based on recorded activity and the platform's current methodology. It is not an official contest result and should not be used to compare students as if it were an exam grade.":"No. Es un indicador interno de práctica basado en la actividad registrada y la metodología actual de la plataforma. No es un resultado oficial y no debe utilizarse para comparar estudiantes como si fuera una nota de examen.","How does my profile change?":"¿Cómo cambia mi perfil?","When you record a problem as solved or attempted, the platform associates it with a mathematical skill area and updates the related practice indicators. The estimate is limited by the quality and amount of available data.":"Cuando registras un problema como resuelto o intentado, la plataforma lo asocia con un área matemática y actualiza los indicadores correspondientes. La estimación depende de la calidad y cantidad de datos disponibles.","Are all problems available in English?":"¿Todos los problemas están disponibles en inglés?","Not necessarily. Some problems remain in their source language, and machine-translated material is labelled so students know that the wording may need checking against the original.":"No necesariamente. Algunos problemas se mantienen en su idioma original y el material traducido automáticamente se etiqueta para que los estudiantes sepan que puede ser necesario comprobarlo.","Can other students see my account?":"¿Otros estudiantes pueden ver mi cuenta?","The current workspace is private to the signed-in account. The platform does not currently publish a public student leaderboard or public student profile.":"El espacio de trabajo actual es privado para la cuenta que ha iniciado sesión. La plataforma no publica clasificaciones ni perfiles públicos de estudiantes.","What if I forget my password?":"¿Qué ocurre si olvido mi contraseña?","Use the Forgot password link on the sign-in screen. A password reset link will be sent to the verified email address associated with the account.":"Usa el enlace «¿Olvidaste tu contraseña?» en la pantalla de inicio de sesión. Enviaremos un enlace de restablecimiento al correo verificado asociado a la cuenta.","Does Olympiad Intelligence replace teachers or official sources?":"¿Olympiad Intelligence sustituye a los profesores o a las fuentes oficiales?","No. It is a practice and reflection tool. Always check official competition materials and ask a teacher when a problem statement, translation, or explanation is unclear.":"No. Es una herramienta de práctica y reflexión. Consulta siempre los materiales oficiales y pregunta a un profesor cuando un enunciado, una traducción o una explicación no esté clara.",
    "ABOUT THE PROJECT / 01":"SOBRE EL PROYECTO / 01","A more intelligent way to approach mathematical olympiads.":"Una forma más inteligente de preparar las olimpiadas matemáticas.","MATHEMATICS":"MATEMÁTICAS","DATA & AI":"DATOS E IA","PROBLEM SOLVING":"RESOLUCIÓN DE PROBLEMAS","FOUNDER / BUILDER":"FUNDADOR / CREADOR","THE PERSON BEHIND THE PROJECT / 02":"LA PERSONA DETRÁS DEL PROYECTO / 02","The story behind":"La historia detrás de","the idea.":"la idea.","Founder & Developer":"Fundador y desarrollador","BUILT WITH CURIOSITY":"CREADO CON CURIOSIDAD","BAKU, AZERBAIJAN":"BAKÚ, AZERBAIYÁN",
    "DATA & PRIVACY":"DATOS Y PRIVACIDAD","Privacy Policy":"Política de privacidad","Last updated: 29 November 2026":"Última actualización: 29 de noviembre de 2026","SERVICE RULES":"NORMAS DEL SERVICIO","Terms of Service":"Condiciones del servicio","GET IN TOUCH":"PONTE EN CONTACTO","For questions, feedback, or support, you can reach the project owner through the contact details below.":"Para preguntas, comentarios o asistencia, puedes contactar con el responsable del proyecto mediante los datos siguientes.","EMAIL":"CORREO ELECTRÓNICO","PHONE":"TELÉFONO","Privacy":"Privacidad","Terms":"Condiciones","Back to top ↑":"Volver arriba ↑",
    "← Back to website":"← Volver al sitio web","← Back to sign in":"← Volver a iniciar sesión","YOUR PERSONAL MATHEMATICS PROFILE":"TU PERFIL MATEMÁTICO PERSONAL","Make progress measurable.":"Haz que el progreso sea medible.","Forgot your password?":"¿Olvidaste tu contraseña?","Choose a new password.":"Elige una nueva contraseña.","Verify your email.":"Verifica tu correo electrónico.","Welcome back.":"Te damos la bienvenida.","Create your own workspace. Your practice history, skill ratings, and player card belong to your account.":"Crea tu propio espacio. Tu historial de práctica, puntuaciones y tarjeta pertenecen a tu cuenta.","Enter the email address connected to your account. We will send a reset link if a verified account matches.":"Introduce el correo asociado a tu cuenta. Enviaremos un enlace si encontramos una cuenta verificada.","Choose a new password for your Olympiad Intelligence account.":"Elige una nueva contraseña para tu cuenta de Olympiad Intelligence.","Enter the email address you used to register and we will resend the verification link if needed.":"Introduce el correo que usaste para registrarte y volveremos a enviar el enlace de verificación si es necesario.","Sign in to continue your personalized olympiad training.":"Inicia sesión para continuar tu entrenamiento olímpico personalizado.","Email address":"Correo electrónico","Password":"Contraseña","New password":"Nueva contraseña","Your name":"Tu nombre","How should we call you?":"¿Cómo debemos llamarte?","Your password":"Tu contraseña","At least 10 characters":"Al menos 10 caracteres","Show password":"Mostrar contraseña","Hide password":"Ocultar contraseña","Forgot password?":"¿Olvidaste tu contraseña?","Resend verification email":"Reenviar correo de verificación","Send reset link":"Enviar enlace de restablecimiento","Save new password":"Guardar nueva contraseña","Resend verification":"Reenviar verificación","Please wait…":"Espera…","Create account":"Crear cuenta","Sign in":"Iniciar sesión","Your data is kept separate from other student profiles.":"Tus datos se mantienen separados de los perfiles de otros estudiantes.",
    "YOUR MATHEMATICS WORKSPACE":"TU ESPACIO DE TRABAJO MATEMÁTICO","Overview":"Resumen","Problem bank":"Banco de problemas","My card":"Mi tarjeta","Log out ↗":"Cerrar sesión ↗","Explore your skills, build a problem-solving record, and let your profile reflect the work you put in.":"Explora tus habilidades, registra cómo resuelves problemas y deja que tu perfil refleje tu esfuerzo.","OVERALL RATING":"PUNTUACIÓN GENERAL","PROBLEMS SOLVED":"PROBLEMAS RESUELTOS","ATTEMPTS RECORDED":"INTENTOS REGISTRADOS","SKILLS MEASURED":"HABILIDADES MEDIDAS","Marked as solved in your profile":"Marcados como resueltos en tu perfil","Unique problems attempted":"Problemas únicos intentados","Domains with recorded practice":"Áreas con práctica registrada","SKILL MATRIX":"MATRIZ DE HABILIDADES","Your mathematical profile":"Tu perfil matemático","View player card ↗":"Ver tarjeta de jugador ↗","YOUR NEXT STEP":"TU SIGUIENTE PASO","One good problem at a time.":"Un buen problema a la vez.","Practice across algebra, geometry, number theory, proof, and more. Every recorded attempt shapes your personal rating.":"Practica álgebra, geometría, teoría de números, demostraciones y más. Cada intento registrado influye en tu puntuación personal.","Explore the problem bank ↗":"Explorar el banco de problemas ↗","Personal practice · Mathematical thinking · Progress over time":"Práctica personal · Pensamiento matemático · Progreso a lo largo del tiempo","YOUR PLAYER IDENTITY":"TU IDENTIDAD COMO JUGADOR","MathNet player card":"Tarjeta de jugador de MathNet","Built from your own recorded practice. It changes as your skill ratings develop.":"Se crea a partir de tu práctica registrada y cambia a medida que desarrollas tus habilidades.","↓ Download card":"↓ Descargar tarjeta","About this rating":"Sobre esta puntuación","Hide card details −":"Ocultar detalles de la tarjeta −","How the card is calculated +":"Cómo se calcula la tarjeta +","PERSONALIZED PROBLEM BANK":"BANCO DE PROBLEMAS PERSONALIZADO","Find your next challenge.":"Encuentra tu próximo desafío.","Each account gets its own practice order and its own rating history.":"Cada cuenta tiene su propio orden de práctica e historial de puntuaciones.","Search problems":"Buscar problemas","Filter by domain":"Filtrar por área","All domains":"Todas las áreas","No problems found.":"No se encontraron problemas.","No unseen problems match yet.":"Todavía no hay problemas nuevos que coincidan.","Open problem":"Abrir problema","Load more problems":"Cargar más problemas","Loading…":"Cargando…","English":"Inglés","Translated · review":"Traducido · revisar","Translate · ":"Traducir · ","English translation pending":"Traducción al inglés pendiente","Machine translation · review recommended":"Traducción automática · se recomienda revisar","Mathematical wording should be checked against the original source.":"La formulación matemática debe comprobarse con la fuente original.","PROBLEM VIEW":"VISTA DEL PROBLEMA","PROBLEM STATEMENT":"ENUNCIADO DEL PROBLEMA","SOURCE":"FUENTE","DIFFICULTY":"DIFICULTAD","FIT":"ADECUACIÓN","Close":"Cerrar","Close problem":"Cerrar problema","Attempted":"Intentado","Solved ✓":"Resuelto ✓","Hide extracted answer":"Ocultar respuesta extraída","Reveal extracted answer":"Mostrar respuesta extraída","Dataset source":"Fuente del conjunto de datos","Not measured":"Sin medir","Strong":"Fuerte","Developing":"En desarrollo","Unknown":"Desconocido","All":"Todos","Close report dialog":"Cerrar ventana del informe","Report information":"Informar sobre la información","Help us keep problem information accurate.":"Ayúdanos a mantener correcta la información de los problemas.","CURRENT INFORMATION":"INFORMACIÓN ACTUAL","WHAT'S WRONG?":"¿QUÉ ESTÁ MAL?","SUGGESTED CORRECTION":"CORRECCIÓN SUGERIDA","Optional":"Opcional","Cancel":"Cancelar","THANK YOU":"GRACIAS","Report submitted":"Informe enviado","Your correction has been saved and will be reviewed for accuracy.":"Tu corrección se ha guardado y se revisará su exactitud.","Tell us what should be changed...":"Cuéntanos qué debería cambiarse...","Please enter a suggested correction.":"Introduce una corrección sugerida.","Submit report":"Enviar informe","Submitting...":"Enviando...","Wrong competition":"Competición incorrecta","Wrong year":"Año incorrecto","Wrong problem number":"Número de problema incorrecto","Wrong problem":"Problema incorrecto","Other":"Otro","Current overall rating snapshot":"Instantánea de la puntuación general actual","Recorded performance history":"Historial de rendimiento registrado","One current snapshot · no history available":"Una instantánea actual · no hay historial disponible","No progression data available.":"No hay datos de progresión disponibles.","ADAPTIVE TRAINING PATH":"RUTA DE ENTRENAMIENTO ADAPTATIVA","Recommended Problems":"Problemas recomendados","Ranked using skill-priority and difficulty-fit signals":"Ordenados según la prioridad de habilidades y la adecuación de dificultad","No recommendations match the current filter.":"Ninguna recomendación coincide con el filtro actual.","View problem":"Ver problema","Mathematics":"Matemáticas","Olympiad problem":"Problema de olimpiada","A useful problem for measuring a skill we have not assessed yet.":"Un problema útil para medir una habilidad que aún no hemos evaluado.","An excellent match for your current level and training zone.":"Una excelente opción para tu nivel y zona de entrenamiento actuales.","Fits your current training zone and gives you a useful next challenge.":"Se ajusta a tu zona de entrenamiento actual y te ofrece un buen reto.","A strong difficulty match for your current level.":"Una dificultad adecuada para tu nivel actual.","A little more challenging than usual, making it useful for progression.":"Un poco más difícil de lo habitual, útil para progresar.","Recommended with high confidence based on your current profile.":"Recomendado con alta confianza según tu perfil actual.","Selected as part of your personalized training path.":"Seleccionado como parte de tu ruta de entrenamiento personalizada."
  },
  tr: {
    "Home":"Ana sayfa","Platform":"Platform","How it works":"Nasıl çalışır","FAQ":"SSS","About":"Hakkında","Founder":"Kurucu","Contact owner":"Proje sahibiyle iletişim","Log in":"Giriş yap","Sign up":"Kayıt ol",
    "A focused space for mathematical growth":"Matematiksel gelişim için odaklı bir alan","Think deeper.":"Daha derin düşün.","Go further.":"Daha ileri git.","Olympiad Intelligence helps students explore challenging mathematics, understand their skills, and make every practice session count.":"Olympiad Intelligence, öğrencilerin zorlayıcı matematiği keşfetmesine, becerilerini anlamasına ve her çalışma oturumundan verim almasına yardımcı olur.","Create your account":"Hesabını oluştur","I already have an account":"Zaten hesabım var","Practice with purpose":"Amaçlı çalış","Learn from every problem":"Her problemden öğren","PERSONAL RATING":"KİŞİSEL PUAN","OVR · ILLUSTRATIVE":"OVR · ÖRNEK","MATHEMATICAL SKILL PROFILE":"MATEMATİKSEL BECERİ PROFİLİ","NUMBER THEORY":"SAYILAR TEORİSİ","SKILLS, NOT SHORTCUTS.":"KISAYOL DEĞİL, BECERİ.","Built around your progress":"Gelişimine göre tasarlandı",
    "THE PLATFORM":"PLATFORM","A better way to approach":"Her zorluğa","every challenge.":"daha iyi bir yaklaşım.","Understand your strengths":"Güçlü yönlerini anla","Build a personal picture of your mathematical skills across algebra, geometry, number theory, proof, and more.":"Cebir, geometri, sayılar teorisi, ispat ve diğer alanlardaki matematik becerilerinin kişisel bir görünümünü oluştur.","Find your next problem":"Sıradaki problemini bul","Explore an olympiad problem bank by topic, competition, and estimated difficulty.":"Olimpiyat problem bankasını konuya, yarışmaya ve tahmini zorluğa göre keşfet.","Make progress visible":"İlerlemeni görünür kıl","Record your practice, follow your progress, and develop a player card that reflects your work.":"Çalışmalarını kaydet, ilerlemeni takip et ve emeğini yansıtan bir oyuncu kartı oluştur.",
    "HOW IT WORKS":"NASIL ÇALIŞIR","Small steps.":"Küçük adımlar.","Meaningful progress.":"Anlamlı ilerleme.","Register with an email address and verify it. Your personal workspace keeps your attempts and progress separate.":"E-posta adresinle kaydol ve doğrula. Kişisel çalışma alanın denemelerini ve ilerlemeni ayrı tutar.","Choose a problem":"Bir problem seç","Explore the problem bank and find tasks by subject, competition, and estimated difficulty.":"Problem bankasını keşfet; konuya, yarışmaya ve tahmini zorluğa göre sorular bul.","Record and reflect":"Kaydet ve değerlendir","Mark problems as solved or attempted. Your profile summarizes the practice evidence collected over time.":"Problemleri çözüldü veya denendi olarak işaretle. Profilin zaman içinde toplanan çalışma verilerini özetler.","Ratings are estimates, not official results. They become more informative as you record more practice.":"Puanlar resmi sonuç değil, tahmindir. Daha fazla çalışma kaydettikçe daha anlamlı hâle gelir.",
    "QUESTIONS":"SORULAR","Good to":"Bilmekte","know.":"fayda var.","Is the rating an official olympiad score?":"Puan resmi bir olimpiyat sonucu mu?","No. It is an internal practice indicator based on recorded activity and the platform's current methodology. It is not an official contest result and should not be used to compare students as if it were an exam grade.":"Hayır. Kaydedilen etkinliğe ve platformun mevcut yöntemine dayalı dahili bir çalışma göstergesidir. Resmî yarışma sonucu değildir ve öğrencileri sınav notu gibi karşılaştırmak için kullanılmamalıdır.","How does my profile change?":"Profilim nasıl değişir?","When you record a problem as solved or attempted, the platform associates it with a mathematical skill area and updates the related practice indicators. The estimate is limited by the quality and amount of available data.":"Bir problemi çözüldü veya denendi olarak kaydettiğinde platform onu ilgili matematik becerisiyle ilişkilendirir ve göstergeleri günceller. Tahmin, verinin kalitesi ve miktarıyla sınırlıdır.","Are all problems available in English?":"Tüm problemler İngilizce mi?","Not necessarily. Some problems remain in their source language, and machine-translated material is labelled so students know that the wording may need checking against the original.":"Her zaman değil. Bazı problemler kaynak dilinde kalır; makine çevirileri, ifadelerin orijinaliyle kontrol edilmesi gerekebileceğini belirtmek için etiketlenir.","Can other students see my account?":"Diğer öğrenciler hesabımı görebilir mi?","The current workspace is private to the signed-in account. The platform does not currently publish a public student leaderboard or public student profile.":"Mevcut çalışma alanı yalnızca oturum açan hesaba özeldir. Platform şu anda herkese açık öğrenci sıralaması veya profili yayımlamaz.","What if I forget my password?":"Şifremi unutursam ne olur?","Use the Forgot password link on the sign-in screen. A password reset link will be sent to the verified email address associated with the account.":"Giriş ekranındaki Şifremi unuttum bağlantısını kullan. Hesabına bağlı doğrulanmış e-posta adresine parola sıfırlama bağlantısı gönderilir.","Does Olympiad Intelligence replace teachers or official sources?":"Olympiad Intelligence öğretmenlerin veya resmî kaynakların yerini alır mı?","No. It is a practice and reflection tool. Always check official competition materials and ask a teacher when a problem statement, translation, or explanation is unclear.":"Hayır. Bir çalışma ve değerlendirme aracıdır. Problem metni, çeviri veya açıklama net değilse resmî yarışma kaynaklarını kontrol et ve öğretmenine danış.",
    "ABOUT THE PROJECT / 01":"PROJE HAKKINDA / 01","A more intelligent way to approach mathematical olympiads.":"Matematik olimpiyatlarına daha akıllı bir yaklaşım.","MATHEMATICS":"MATEMATİK","DATA & AI":"VERİ VE YAPAY ZEKÂ","PROBLEM SOLVING":"PROBLEM ÇÖZME","FOUNDER / BUILDER":"KURUCU / GELİŞTİRİCİ","THE PERSON BEHIND THE PROJECT / 02":"PROJENİN ARKASINDAKİ KİŞİ / 02","The story behind":"Fikrin","the idea.":"hikâyesi.","Founder & Developer":"Kurucu ve geliştirici","BUILT WITH CURIOSITY":"MERAKLA GELİŞTİRİLDİ","BAKU, AZERBAIJAN":"BAKÜ, AZERBAYCAN",
    "DATA & PRIVACY":"VERİ VE GİZLİLİK","Privacy Policy":"Gizlilik Politikası","Last updated: 29 November 2026":"Son güncelleme: 29 Kasım 2026","SERVICE RULES":"HİZMET KURALLARI","Terms of Service":"Kullanım Koşulları","GET IN TOUCH":"İLETİŞİME GEÇ","For questions, feedback, or support, you can reach the project owner through the contact details below.":"Sorular, geri bildirim veya destek için aşağıdaki iletişim bilgileri üzerinden proje sahibiyle iletişime geçebilirsin.","EMAIL":"E-POSTA","PHONE":"TELEFON","Privacy":"Gizlilik","Terms":"Koşullar","Back to top ↑":"Başa dön ↑",
    "← Back to website":"← Web sitesine dön","← Back to sign in":"← Girişe dön","YOUR PERSONAL MATHEMATICS PROFILE":"KİŞİSEL MATEMATİK PROFİLİN","Make progress measurable.":"İlerlemeni ölçülebilir kıl.","Forgot your password?":"Şifreni mi unuttun?","Choose a new password.":"Yeni bir parola seç.","Verify your email.":"E-postanı doğrula.","Welcome back.":"Tekrar hoş geldin.","Create your own workspace. Your practice history, skill ratings, and player card belong to your account.":"Kendi çalışma alanını oluştur. Çalışma geçmişin, beceri puanların ve oyuncu kartın hesabına aittir.","Enter the email address connected to your account. We will send a reset link if a verified account matches.":"Hesabına bağlı e-posta adresini gir. Doğrulanmış bir hesap varsa sıfırlama bağlantısı göndeririz.","Choose a new password for your Olympiad Intelligence account.":"Olympiad Intelligence hesabın için yeni bir parola seç.","Enter the email address you used to register and we will resend the verification link if needed.":"Kayıtta kullandığın e-posta adresini gir; gerekirse doğrulama bağlantısını yeniden göndeririz.","Sign in to continue your personalized olympiad training.":"Kişiselleştirilmiş olimpiyat çalışmalarına devam etmek için giriş yap.","Email address":"E-posta adresi","Password":"Parola","New password":"Yeni parola","Your name":"Adın","How should we call you?":"Sana nasıl hitap edelim?","Your password":"Parolan","At least 10 characters":"En az 10 karakter","Show password":"Parolayı göster","Hide password":"Parolayı gizle","Forgot password?":"Şifreni mi unuttun?","Resend verification email":"Doğrulama e-postasını yeniden gönder","Send reset link":"Sıfırlama bağlantısı gönder","Save new password":"Yeni parolayı kaydet","Resend verification":"Doğrulamayı yeniden gönder","Please wait…":"Lütfen bekle…","Create account":"Hesap oluştur","Sign in":"Giriş yap","Your data is kept separate from other student profiles.":"Verilerin diğer öğrenci profillerinden ayrı tutulur.",
    "YOUR MATHEMATICS WORKSPACE":"MATEMATİK ÇALIŞMA ALANIN","Overview":"Genel bakış","Problem bank":"Problem bankası","My card":"Kartım","Log out ↗":"Çıkış yap ↗","Explore your skills, build a problem-solving record, and let your profile reflect the work you put in.":"Becerilerini keşfet, problem çözme geçmişi oluştur ve profilinin emeğini yansıtmasını sağla.","OVERALL RATING":"GENEL PUAN","PROBLEMS SOLVED":"ÇÖZÜLEN PROBLEMLER","ATTEMPTS RECORDED":"KAYDEDİLEN DENEMELER","SKILLS MEASURED":"ÖLÇÜLEN BECERİLER","Marked as solved in your profile":"Profilinde çözüldü olarak işaretlendi","Unique problems attempted":"Denediğin benzersiz problemler","Domains with recorded practice":"Çalışma kaydı bulunan alanlar","SKILL MATRIX":"BECERİ MATRİSİ","Your mathematical profile":"Matematik profilin","View player card ↗":"Oyuncu kartını görüntüle ↗","YOUR NEXT STEP":"SONRAKİ ADIMIN","One good problem at a time.":"Her seferinde bir iyi problem.","Practice across algebra, geometry, number theory, proof, and more. Every recorded attempt shapes your personal rating.":"Cebir, geometri, sayılar teorisi, ispat ve daha fazlasında çalış. Her kayıtlı deneme kişisel puanını şekillendirir.","Explore the problem bank ↗":"Problem bankasını keşfet ↗","Personal practice · Mathematical thinking · Progress over time":"Kişisel çalışma · Matematiksel düşünme · Zaman içinde ilerleme","YOUR PLAYER IDENTITY":"OYUNCU KİMLİĞİN","MathNet player card":"MathNet oyuncu kartı","Built from your own recorded practice. It changes as your skill ratings develop.":"Kendi çalışma kayıtlarından oluşturulur. Beceri puanların geliştikçe değişir.","↓ Download card":"↓ Kartı indir","About this rating":"Bu puan hakkında","Hide card details −":"Kart ayrıntılarını gizle −","How the card is calculated +":"Kart nasıl hesaplanır +","PERSONALIZED PROBLEM BANK":"KİŞİSEL PROBLEM BANKASI","Find your next challenge.":"Sıradaki meydan okumayı bul.","Each account gets its own practice order and its own rating history.":"Her hesabın kendine özel çalışma sırası ve puan geçmişi vardır.","Search problems":"Problem ara","Filter by domain":"Alana göre filtrele","All domains":"Tüm alanlar","No problems found.":"Problem bulunamadı.","No unseen problems match yet.":"Henüz eşleşen yeni problem yok.","Open problem":"Problemi aç","Load more problems":"Daha fazla problem yükle","Loading…":"Yükleniyor…","English":"İngilizce","Translated · review":"Çevrildi · kontrol et","Translate · ":"Çevir · ","English translation pending":"İngilizce çeviri bekleniyor","Machine translation · review recommended":"Makine çevirisi · kontrol önerilir","Mathematical wording should be checked against the original source.":"Matematiksel ifade özgün kaynakla karşılaştırılmalıdır.","PROBLEM VIEW":"PROBLEM GÖRÜNÜMÜ","PROBLEM STATEMENT":"PROBLEM METNİ","SOURCE":"KAYNAK","DIFFICULTY":"ZORLUK","FIT":"UYGUNLUK","Close":"Kapat","Close problem":"Problemi kapat","Attempted":"Denendi","Solved ✓":"Çözüldü ✓","Hide extracted answer":"Çıkarılan yanıtı gizle","Reveal extracted answer":"Çıkarılan yanıtı göster","Dataset source":"Veri kümesi kaynağı","Not measured":"Ölçülmedi","Strong":"Güçlü","Developing":"Gelişiyor","Unknown":"Bilinmiyor","All":"Tümü","Close report dialog":"Rapor penceresini kapat","Report information":"Bilgileri bildir","Help us keep problem information accurate.":"Problem bilgilerinin doğruluğunu korumamıza yardımcı ol.","CURRENT INFORMATION":"MEVCUT BİLGİ","WHAT'S WRONG?":"SORUN NEDİR?","SUGGESTED CORRECTION":"ÖNERİLEN DÜZELTME","Optional":"İsteğe bağlı","Cancel":"İptal","THANK YOU":"TEŞEKKÜRLER","Report submitted":"Bildirim gönderildi","Your correction has been saved and will be reviewed for accuracy.":"Düzeltmen kaydedildi ve doğruluk açısından incelenecek.","Tell us what should be changed...":"Nelerin değiştirilmesi gerektiğini yaz...","Please enter a suggested correction.":"Lütfen bir düzeltme önerisi gir.","Submit report":"Bildirimi gönder","Submitting...":"Gönderiliyor...","Wrong competition":"Yanlış yarışma","Wrong year":"Yanlış yıl","Wrong problem number":"Yanlış problem numarası","Wrong problem":"Yanlış problem","Other":"Diğer","Current overall rating snapshot":"Mevcut genel puan görünümü","Recorded performance history":"Kaydedilen performans geçmişi","One current snapshot · no history available":"Tek bir güncel görünüm · geçmiş veri yok","No progression data available.":"İlerleme verisi bulunmuyor.","ADAPTIVE TRAINING PATH":"UYARLAMALI ÇALIŞMA YOLU","Recommended Problems":"Önerilen problemler","Ranked using skill-priority and difficulty-fit signals":"Beceri önceliği ve zorluk uyumu göstergelerine göre sıralandı","No recommendations match the current filter.":"Mevcut filtreyle eşleşen öneri yok.","View problem":"Problemi görüntüle","Mathematics":"Matematik","Olympiad problem":"Olimpiyat problemi","A useful problem for measuring a skill we have not assessed yet.":"Henüz ölçmediğimiz bir beceriyi değerlendirmek için yararlı bir problem.","An excellent match for your current level and training zone.":"Mevcut seviyen ve çalışma bölgen için mükemmel bir eşleşme.","Fits your current training zone and gives you a useful next challenge.":"Mevcut çalışma bölgene uyar ve yararlı bir sonraki meydan okuma sunar.","A strong difficulty match for your current level.":"Mevcut seviyen için uygun bir zorluk eşleşmesi.","A little more challenging than usual, making it useful for progression.":"Biraz alışılmışın dışında zor; ilerlemek için yararlı.","Recommended with high confidence based on your current profile.":"Mevcut profiline dayanarak yüksek güvenle önerildi.","Selected as part of your personalized training path.":"Kişiselleştirilmiş çalışma yolunun bir parçası olarak seçildi."
  },
  az: {
    "Home":"Ana səhifə","Platform":"Platforma","How it works":"İş prinsipi","FAQ":"Tez-tez verilən suallar","About":"Haqqında","Founder":"Təsisçi","Contact owner":"Sahib ilə əlaqə","Log in":"Daxil ol","Sign up":"Qeydiyyat",
    "A focused space for mathematical growth":"Riyazi inkişaf üçün fokuslanmış məkan","Think deeper.":"Daha dərindən düşün.","Go further.":"Daha irəli get.","Olympiad Intelligence helps students explore challenging mathematics, understand their skills, and make every practice session count.":"Olympiad Intelligence şagirdlərə çətin riyaziyyatı araşdırmağa, bacarıqlarını anlamağa və hər məşq sessiyasından maksimum fayda əldə etməyə kömək edir.","Create your account":"Hesabını yarat","I already have an account":"Artıq hesabım var","Practice with purpose":"Məqsədli məşq et","Learn from every problem":"Hər məsələdən öyrən","PERSONAL RATING":"ŞƏXSİ REYTİNQ","OVR · ILLUSTRATIVE":"OVR · NÜMUNƏ","MATHEMATICAL SKILL PROFILE":"RİYAZİ BACARIQ PROFİLİ","NUMBER THEORY":"ƏDƏDLƏR NƏZƏRİYYƏSİ","SKILLS, NOT SHORTCUTS.":"QISA YOL DEYİL, BACARIQ.","Built around your progress":"İnkişafına uyğun qurulub",
    "THE PLATFORM":"PLATFORMA","A better way to approach":"Hər çətinliyə","every challenge.":"daha yaxşı yanaşma.","Understand your strengths":"Güclü tərəflərini anla","Build a personal picture of your mathematical skills across algebra, geometry, number theory, proof, and more.":"Cəbr, həndəsə, ədədlər nəzəriyyəsi, isbat və digər sahələr üzrə riyazi bacarıqlarının şəxsi mənzərəsini yarat.","Find your next problem":"Növbəti məsələsini tap","Explore an olympiad problem bank by topic, competition, and estimated difficulty.":"Olimpiada məsələləri bankını mövzuya, yarışa və təxmini çətinliyə görə araşdır.","Make progress visible":"İrəliləyişini görünən et","Record your practice, follow your progress, and develop a player card that reflects your work.":"Məşqlərini qeyd et, irəliləyişini izlə və əməyini əks etdirən oyunçu kartı yarat.",
    "HOW IT WORKS":"NECƏ İŞLƏYİR","Small steps.":"Kiçik addımlar.","Meaningful progress.":"Mənalı irəliləyiş.","Register with an email address and verify it. Your personal workspace keeps your attempts and progress separate.":"E-poçt ünvanı ilə qeydiyyatdan keç və onu təsdiqlə. Şəxsi iş sahən cəhdlərini və irəliləyişini ayrıca saxlayır.","Choose a problem":"Məsələ seç","Explore the problem bank and find tasks by subject, competition, and estimated difficulty.":"Məsələlər bankını araşdır və fənnə, yarışa, təxmini çətinliyə görə tapşırıqlar seç.","Record and reflect":"Qeyd et və dəyərləndir","Mark problems as solved or attempted. Your profile summarizes the practice evidence collected over time.":"Məsələləri həll edilib və ya cəhd edilib kimi işarələ. Profilin zamanla toplanan məşq məlumatlarını ümumiləşdirir.","Ratings are estimates, not official results. They become more informative as you record more practice.":"Reytinqlər rəsmi nəticə deyil, təxminidir. Daha çox məşq qeyd etdikcə daha informativ olur.",
    "QUESTIONS":"SUALLAR","Good to":"Bilmək","know.":"faydalıdır.","Is the rating an official olympiad score?":"Reytinq rəsmi olimpiada nəticəsidir?","No. It is an internal practice indicator based on recorded activity and the platform's current methodology. It is not an official contest result and should not be used to compare students as if it were an exam grade.":"Xeyr. Bu, qeydə alınmış fəaliyyətə və platformanın hazırkı metodologiyasına əsaslanan daxili məşq göstəricisidir. Rəsmi yarış nəticəsi deyil və şagirdləri imtahan balı kimi müqayisə etmək üçün istifadə edilməməlidir.","How does my profile change?":"Profilim necə dəyişir?","When you record a problem as solved or attempted, the platform associates it with a mathematical skill area and updates the related practice indicators. The estimate is limited by the quality and amount of available data.":"Məsələni həll edilib və ya cəhd edilib kimi qeyd etdikdə platforma onu riyazi bacarıq sahəsi ilə əlaqələndirir və uyğun məşq göstəricilərini yeniləyir. Qiymətləndirmə mövcud məlumatın keyfiyyəti və miqdarı ilə məhdudlaşır.","Are all problems available in English?":"Bütün məsələlər ingilis dilindədir?","Not necessarily. Some problems remain in their source language, and machine-translated material is labelled so students know that the wording may need checking against the original.":"Mütləq deyil. Bəzi məsələlər orijinal dilində qalır, maşın tərcüməsi olan material isə işarələnir ki, şagirdlər ifadəni ilkin mənbə ilə yoxlamağın lazım ola biləcəyini bilsinlər.","Can other students see my account?":"Digər şagirdlər hesabımı görə bilər?","The current workspace is private to the signed-in account. The platform does not currently publish a public student leaderboard or public student profile.":"Hazırkı iş sahəsi yalnız daxil olmuş hesaba məxsusdur. Platforma hazırda açıq şagird reytinqi və ya ictimai profil yayımlamır.","What if I forget my password?":"Parolumu unutsam nə etməliyəm?","Use the Forgot password link on the sign-in screen. A password reset link will be sent to the verified email address associated with the account.":"Giriş ekranında Parolu unutdum keçidindən istifadə et. Hesaba bağlı təsdiqlənmiş e-poçt ünvanına parolun sıfırlanması üçün keçid göndəriləcək.","Does Olympiad Intelligence replace teachers or official sources?":"Olympiad Intelligence müəllimləri və ya rəsmi mənbələri əvəz edir?","No. It is a practice and reflection tool. Always check official competition materials and ask a teacher when a problem statement, translation, or explanation is unclear.":"Xeyr. Bu, məşq və düşünmə vasitəsidir. Məsələ mətni, tərcümə və ya izah aydın olmadıqda rəsmi yarış materiallarını yoxla və müəllimindən soruş.",
    "ABOUT THE PROJECT / 01":"LAYİHƏ HAQQINDA / 01","A more intelligent way to approach mathematical olympiads.":"Riyaziyyat olimpiadalarına daha ağıllı yanaşma.","MATHEMATICS":"RİYAZİYYAT","DATA & AI":"DATA VƏ SÜNİ İNTELLEKT","PROBLEM SOLVING":"MƏSƏLƏ HƏLLİ","FOUNDER / BUILDER":"TƏSİSÇİ / YARADICI","THE PERSON BEHIND THE PROJECT / 02":"LAYİHƏNİN ARXASINDAKI ŞƏXS / 02","The story behind":"İdeyanın","the idea.":"hekayəsi.","Founder & Developer":"Təsisçi və proqramçı","BUILT WITH CURIOSITY":"MARAQLA YARADILIB","BAKU, AZERBAIJAN":"BAKI, AZƏRBAYCAN",
    "DATA & PRIVACY":"MƏLUMATLAR VƏ MƏXFİLİK","Privacy Policy":"Məxfilik siyasəti","Last updated: 29 November 2026":"Son yenilənmə: 29 noyabr 2026","SERVICE RULES":"XİDMƏT QAYDALARI","Terms of Service":"İstifadə şərtləri","GET IN TOUCH":"ƏLAQƏ SAXLA","For questions, feedback, or support, you can reach the project owner through the contact details below.":"Suallar, rəylər və dəstək üçün aşağıdakı əlaqə məlumatları vasitəsilə layihə sahibi ilə əlaqə saxlaya bilərsən.","EMAIL":"E-POÇT","PHONE":"TELEFON","Privacy":"Məxfilik","Terms":"Şərtlər","Back to top ↑":"Yuxarı qayıt ↑",
    "← Back to website":"← Veb-sayta qayıt","← Back to sign in":"← Girişə qayıt","YOUR PERSONAL MATHEMATICS PROFILE":"ŞƏXSİ RİYAZİ PROFİLİN","Make progress measurable.":"İrəliləyişi ölçülə bilən et.","Forgot your password?":"Parolunu unutmusan?","Choose a new password.":"Yeni parol seç.","Verify your email.":"E-poçtunu təsdiqlə.","Welcome back.":"Yenidən xoş gəldin.","Create your own workspace. Your practice history, skill ratings, and player card belong to your account.":"Öz iş sahəni yarat. Məşq tarixçən, bacarıq reytinqlərin və oyunçu kartın hesabına məxsusdur.","Enter the email address connected to your account. We will send a reset link if a verified account matches.":"Hesabına bağlı e-poçt ünvanını daxil et. Təsdiqlənmiş hesab uyğun gəlsə, sıfırlama linki göndəriləcək.","Choose a new password for your Olympiad Intelligence account.":"Olympiad Intelligence hesabın üçün yeni parol seç.","Enter the email address you used to register and we will resend the verification link if needed.":"Qeydiyyat zamanı istifadə etdiyin e-poçt ünvanını daxil et, lazım olsa təsdiqləmə linkini yenidən göndərək.","Sign in to continue your personalized olympiad training.":"Fərdiləşdirilmiş olimpiada məşqinə davam etmək üçün daxil ol.","Email address":"E-poçt ünvanı","Password":"Parol","New password":"Yeni parol","Your name":"Adın","How should we call you?":"Sənə necə müraciət edək?","Your password":"Parolun","At least 10 characters":"Ən azı 10 simvol","Show password":"Parolu göstər","Hide password":"Parolu gizlət","Forgot password?":"Parolu unutmusan?","Resend verification email":"Təsdiqləmə e-poçtunu yenidən göndər","Send reset link":"Sıfırlama linkini göndər","Save new password":"Yeni parolu yadda saxla","Resend verification":"Təsdiqləməni yenidən göndər","Please wait…":"Gözlə…","Create account":"Hesab yarat","Sign in":"Daxil ol","Your data is kept separate from other student profiles.":"Məlumatların digər şagird profillərindən ayrı saxlanılır.",
    "YOUR MATHEMATICS WORKSPACE":"RİYAZİYYAT İŞ SAHƏN","Overview":"Ümumi baxış","Problem bank":"Məsələlər bankı","My card":"Kartım","Log out ↗":"Çıxış et ↗","Explore your skills, build a problem-solving record, and let your profile reflect the work you put in.":"Bacarıqlarını araşdır, məsələ həlli tarixçəsi yarat və profilinin əməyini əks etdirməsinə imkan ver.","OVERALL RATING":"ÜMUMİ REYTİNQ","PROBLEMS SOLVED":"HƏLL EDİLƏN MƏSƏLƏLƏR","ATTEMPTS RECORDED":"QEYDƏ ALINAN CƏHDLƏR","SKILLS MEASURED":"ÖLÇÜLƏN BACARIQLAR","Marked as solved in your profile":"Profilində həll edilib kimi işarələnib","Unique problems attempted":"Cəhd edilən unikal məsələlər","Domains with recorded practice":"Məşq qeydi olan sahələr","SKILL MATRIX":"BACARIQ MATRİSİ","Your mathematical profile":"Riyazi profilin","View player card ↗":"Oyunçu kartına bax ↗","YOUR NEXT STEP":"NÖVBƏTİ ADDIMIN","One good problem at a time.":"Hər dəfə bir yaxşı məsələ.","Practice across algebra, geometry, number theory, proof, and more. Every recorded attempt shapes your personal rating.":"Cəbr, həndəsə, ədədlər nəzəriyyəsi, isbat və daha çox sahədə məşq et. Hər qeyd edilən cəhd şəxsi reytinqini formalaşdırır.","Explore the problem bank ↗":"Məsələlər bankını araşdır ↗","Personal practice · Mathematical thinking · Progress over time":"Şəxsi məşq · Riyazi düşüncə · Zamanla irəliləyiş","YOUR PLAYER IDENTITY":"OYUNÇU KİMLİYİN","MathNet player card":"MathNet oyunçu kartı","Built from your own recorded practice. It changes as your skill ratings develop.":"Öz məşq qeydlərin əsasında qurulur və bacarıq reytinqlərin inkişaf etdikcə dəyişir.","↓ Download card":"↓ Kartı endir","About this rating":"Bu reytinq haqqında","Hide card details −":"Kart təfərrüatlarını gizlət −","How the card is calculated +":"Kart necə hesablanır +","PERSONALIZED PROBLEM BANK":"FƏRDİLƏŞDİRİLMİŞ MƏSƏLƏ BANKI","Find your next challenge.":"Növbəti çağırışını tap.","Each account gets its own practice order and its own rating history.":"Hər hesabın öz məşq sırası və reytinq tarixçəsi olur.","Search problems":"Məsələləri axtar","Filter by domain":"Sahəyə görə filtrlə","All domains":"Bütün sahələr","No problems found.":"Məsələ tapılmadı.","No unseen problems match yet.":"Hələ uyğun yeni məsələ yoxdur.","Open problem":"Məsələni aç","Load more problems":"Daha çox məsələ yüklə","Loading…":"Yüklənir…","English":"İngilis dili","Translated · review":"Tərcümə edilib · yoxla","Translate · ":"Tərcümə et · ","English translation pending":"İngilis dilinə tərcümə gözlənilir","Machine translation · review recommended":"Maşın tərcüməsi · yoxlama tövsiyə olunur","Mathematical wording should be checked against the original source.":"Riyazi ifadə orijinal mənbə ilə yoxlanılmalıdır.","PROBLEM VIEW":"MƏSƏLƏ GÖRÜNÜŞÜ","PROBLEM STATEMENT":"MƏSƏLƏNİN MƏTNİ","SOURCE":"MƏNBƏ","DIFFICULTY":"ÇƏTİNLİK","FIT":"UYĞUNLUQ","Close":"Bağla","Close problem":"Məsələni bağla","Attempted":"Cəhd edilib","Solved ✓":"Həll edilib ✓","Hide extracted answer":"Çıxarılmış cavabı gizlət","Reveal extracted answer":"Çıxarılmış cavabı göstər","Dataset source":"Verilənlər dəstinin mənbəyi","Not measured":"Ölçülməyib","Strong":"Güclü","Developing":"İnkişaf edir","Unknown":"Naməlum","All":"Hamısı","Close report dialog":"Bildiriş pəncərəsini bağla","Report information":"Məlumatı bildir","Help us keep problem information accurate.":"Məsələlər haqqında məlumatın dəqiq olmasına kömək et.","CURRENT INFORMATION":"MÖVCUD MƏLUMAT","WHAT'S WRONG?":"NƏ SƏHV VAR?","SUGGESTED CORRECTION":"TƏKLİF OLUNAN DÜZƏLİŞ","Optional":"İstəyə bağlı","Cancel":"Ləğv et","THANK YOU":"TƏŞƏKKÜRLƏR","Report submitted":"Bildiriş göndərildi","Your correction has been saved and will be reviewed for accuracy.":"Düzəliş təklifin yadda saxlanılıb və dəqiqlik baxımından nəzərdən keçiriləcək.","Tell us what should be changed...":"Nəyin dəyişdirilməli olduğunu yaz...","Please enter a suggested correction.":"Zəhmət olmasa düzəliş təklifi daxil et.","Submit report":"Bildirişi göndər","Submitting...":"Göndərilir...","Wrong competition":"Yanlış yarış","Wrong year":"Yanlış il","Wrong problem number":"Yanlış məsələ nömrəsi","Wrong problem":"Yanlış məsələ","Other":"Digər","Current overall rating snapshot":"Cari ümumi reytinq görünüşü","Recorded performance history":"Qeydə alınmış nəticə tarixçəsi","One current snapshot · no history available":"Bir cari göstərici · tarixçə mövcud deyil","No progression data available.":"İrəliləyiş məlumatı yoxdur.","ADAPTIVE TRAINING PATH":"ADAPTİV MƏŞQ MARŞRUTU","Recommended Problems":"Tövsiyə olunan məsələlər","Ranked using skill-priority and difficulty-fit signals":"Bacarıq prioriteti və çətinlik uyğunluğu göstəricilərinə görə sıralanıb","No recommendations match the current filter.":"Cari filtrə uyğun tövsiyə yoxdur.","View problem":"Məsələyə bax","Mathematics":"Riyaziyyat","Olympiad problem":"Olimpiada məsələsi","A useful problem for measuring a skill we have not assessed yet.":"Hələ qiymətləndirmədiyimiz bacarığı ölçmək üçün faydalı məsələdir.","An excellent match for your current level and training zone.":"Cari səviyyən və məşq zonan üçün əla uyğunluqdur.","Fits your current training zone and gives you a useful next challenge.":"Cari məşq zonana uyğundur və faydalı növbəti çağırış təqdim edir.","A strong difficulty match for your current level.":"Cari səviyyən üçün yaxşı çətinlik uyğunluğudur.","A little more challenging than usual, making it useful for progression.":"Adət etdiyindən bir az çətindir və inkişaf üçün faydalıdır.","Recommended with high confidence based on your current profile.":"Cari profilinə əsasən yüksək əminliklə tövsiyə olunur.","Selected as part of your personalized training path.":"Fərdiləşdirilmiş məşq marşrutunun bir hissəsi kimi seçilib."
  },
  zh: {
    "Home":"首页","Platform":"平台","How it works":"使用方式","FAQ":"常见问题","About":"关于","Founder":"创始人","Contact owner":"联系项目负责人","Log in":"登录","Sign up":"注册",
    "A focused space for mathematical growth":"专注数学成长的空间","Think deeper.":"深入思考。","Go further.":"更进一步。","Olympiad Intelligence helps students explore challenging mathematics, understand their skills, and make every practice session count.":"Olympiad Intelligence 帮助学生探索具有挑战性的数学内容，了解自身能力，并让每次练习都更有价值。","Create your account":"创建账户","I already have an account":"我已有账户","Practice with purpose":"有目标地练习","Learn from every problem":"从每道题中学习","PERSONAL RATING":"个人评分","OVR · ILLUSTRATIVE":"OVR · 示例","MATHEMATICAL SKILL PROFILE":"数学能力档案","NUMBER THEORY":"数论","SKILLS, NOT SHORTCUTS.":"提升能力，而非走捷径。","Built around your progress":"围绕你的进步打造",
    "THE PLATFORM":"平台","A better way to approach":"以更好的方式应对","every challenge.":"每项挑战。","Understand your strengths":"了解自己的优势","Build a personal picture of your mathematical skills across algebra, geometry, number theory, proof, and more.":"建立个人数学能力概览，涵盖代数、几何、数论、证明等领域。","Find your next problem":"寻找下一道题","Explore an olympiad problem bank by topic, competition, and estimated difficulty.":"按主题、竞赛和预估难度探索奥林匹克题库。","Make progress visible":"让进步清晰可见","Record your practice, follow your progress, and develop a player card that reflects your work.":"记录练习、跟踪进展，并创建反映你努力成果的个人卡片。",
    "HOW IT WORKS":"使用流程","Small steps.":"小小的步骤。","Meaningful progress.":"有意义的进步。","Register with an email address and verify it. Your personal workspace keeps your attempts and progress separate.":"使用电子邮箱注册并完成验证。你的个人工作区会单独保存练习记录和进度。","Choose a problem":"选择一道题","Explore the problem bank and find tasks by subject, competition, and estimated difficulty.":"浏览题库，按学科、竞赛和预估难度查找题目。","Record and reflect":"记录与反思","Mark problems as solved or attempted. Your profile summarizes the practice evidence collected over time.":"将题目标记为已解决或已尝试。你的档案会汇总长期积累的练习记录。","Ratings are estimates, not official results. They become more informative as you record more practice.":"评分是估算值，并非官方成绩。随着练习记录增加，评分会更有参考价值。",
    "QUESTIONS":"常见问题","Good to":"值得","know.":"了解。","Is the rating an official olympiad score?":"评分是官方奥赛成绩吗？","No. It is an internal practice indicator based on recorded activity and the platform's current methodology. It is not an official contest result and should not be used to compare students as if it were an exam grade.":"不是。这是根据记录活动和平台当前方法计算的内部练习指标，并非官方竞赛成绩，不应当作考试分数比较学生。","How does my profile change?":"我的档案如何变化？","When you record a problem as solved or attempted, the platform associates it with a mathematical skill area and updates the related practice indicators. The estimate is limited by the quality and amount of available data.":"当你将题目标记为已解决或已尝试时，平台会将其关联到相应数学能力领域，并更新相关练习指标。估算结果受可用数据的质量和数量限制。","Are all problems available in English?":"所有题目都有英文版本吗？","Not necessarily. Some problems remain in their source language, and machine-translated material is labelled so students know that the wording may need checking against the original.":"不一定。部分题目保留原始语言，机器翻译内容会进行标记，提醒学生必要时对照原文检查。","Can other students see my account?":"其他学生能看到我的账户吗？","The current workspace is private to the signed-in account. The platform does not currently publish a public student leaderboard or public student profile.":"当前工作区仅对已登录账户开放。平台目前不会公开学生排行榜或学生个人档案。","What if I forget my password?":"如果忘记密码怎么办？","Use the Forgot password link on the sign-in screen. A password reset link will be sent to the verified email address associated with the account.":"使用登录页面上的“忘记密码”链接。密码重置链接将发送到与账户关联且已验证的邮箱。","Does Olympiad Intelligence replace teachers or official sources?":"Olympiad Intelligence 会取代老师或官方资料吗？","No. It is a practice and reflection tool. Always check official competition materials and ask a teacher when a problem statement, translation, or explanation is unclear.":"不会。这是练习和反思工具。题目、翻译或解释不清楚时，请查阅官方竞赛资料并向老师咨询。",
    "ABOUT THE PROJECT / 01":"项目介绍 / 01","A more intelligent way to approach mathematical olympiads.":"以更智能的方式备战数学奥林匹克竞赛。","MATHEMATICS":"数学","DATA & AI":"数据与人工智能","PROBLEM SOLVING":"问题解决","FOUNDER / BUILDER":"创始人 / 开发者","THE PERSON BEHIND THE PROJECT / 02":"项目背后的人 / 02","The story behind":"这个想法背后的","the idea.":"故事。","Founder & Developer":"创始人与开发者","BUILT WITH CURIOSITY":"由好奇心驱动","BAKU, AZERBAIJAN":"阿塞拜疆·巴库",
    "DATA & PRIVACY":"数据与隐私","Privacy Policy":"隐私政策","Last updated: 29 November 2026":"最后更新：2026年11月29日","SERVICE RULES":"服务规则","Terms of Service":"服务条款","GET IN TOUCH":"联系我们","For questions, feedback, or support, you can reach the project owner through the contact details below.":"如有问题、反馈或需要支持，可通过以下联系方式联系项目负责人。","EMAIL":"邮箱","PHONE":"电话","Privacy":"隐私","Terms":"条款","Back to top ↑":"返回顶部 ↑",
    "← Back to website":"← 返回网站","← Back to sign in":"← 返回登录","YOUR PERSONAL MATHEMATICS PROFILE":"你的个人数学档案","Make progress measurable.":"让进步可以衡量。","Forgot your password?":"忘记密码？","Choose a new password.":"设置新密码。","Verify your email.":"验证邮箱。","Welcome back.":"欢迎回来。","Create your own workspace. Your practice history, skill ratings, and player card belong to your account.":"创建自己的工作区。你的练习历史、能力评分和个人卡片都属于你的账户。","Enter the email address connected to your account. We will send a reset link if a verified account matches.":"输入与你的账户关联的邮箱。如果找到已验证的账户，我们会发送重置链接。","Choose a new password for your Olympiad Intelligence account.":"为你的 Olympiad Intelligence 账户设置新密码。","Enter the email address you used to register and we will resend the verification link if needed.":"输入注册时使用的邮箱，如有需要，我们会重新发送验证链接。","Sign in to continue your personalized olympiad training.":"登录以继续你的个性化奥赛训练。","Email address":"邮箱地址","Password":"密码","New password":"新密码","Your name":"姓名","How should we call you?":"我们该如何称呼你？","Your password":"你的密码","At least 10 characters":"至少 10 个字符","Show password":"显示密码","Hide password":"隐藏密码","Forgot password?":"忘记密码？","Resend verification email":"重新发送验证邮件","Send reset link":"发送重置链接","Save new password":"保存新密码","Resend verification":"重新发送验证","Please wait…":"请稍候…","Create account":"创建账户","Sign in":"登录","Your data is kept separate from other student profiles.":"你的数据与其他学生档案分开保存。",
    "YOUR MATHEMATICS WORKSPACE":"你的数学工作区","Overview":"概览","Problem bank":"题库","My card":"我的卡片","Log out ↗":"退出登录 ↗","Explore your skills, build a problem-solving record, and let your profile reflect the work you put in.":"探索自己的能力，建立解题记录，让个人档案反映你的努力。","OVERALL RATING":"综合评分","PROBLEMS SOLVED":"已解决题目","ATTEMPTS RECORDED":"已记录尝试","SKILLS MEASURED":"已衡量能力","Marked as solved in your profile":"已在档案中标记为解决","Unique problems attempted":"尝试过的不同题目","Domains with recorded practice":"有练习记录的领域","SKILL MATRIX":"能力矩阵","Your mathematical profile":"你的数学档案","View player card ↗":"查看个人卡片 ↗","YOUR NEXT STEP":"下一步","One good problem at a time.":"一次做好一道题。","Practice across algebra, geometry, number theory, proof, and more. Every recorded attempt shapes your personal rating.":"练习代数、几何、数论、证明等领域。每一次记录的尝试都会影响你的个人评分。","Explore the problem bank ↗":"探索题库 ↗","Personal practice · Mathematical thinking · Progress over time":"个人练习 · 数学思维 · 持续进步","YOUR PLAYER IDENTITY":"你的个人身份卡","MathNet player card":"MathNet 个人卡片","Built from your own recorded practice. It changes as your skill ratings develop.":"根据你记录的练习生成，并随着能力评分的发展而变化。","↓ Download card":"↓ 下载卡片","About this rating":"关于此评分","Hide card details −":"隐藏卡片详情 −","How the card is calculated +":"卡片如何计算 +","PERSONALIZED PROBLEM BANK":"个性化题库","Find your next challenge.":"寻找下一个挑战。","Each account gets its own practice order and its own rating history.":"每个账户都有独立的练习顺序和评分历史。","Search problems":"搜索题目","Filter by domain":"按领域筛选","All domains":"所有领域","No problems found.":"未找到题目。","No unseen problems match yet.":"目前没有匹配的新题目。","Open problem":"打开题目","Load more problems":"加载更多题目","Loading…":"加载中…","English":"英语","Translated · review":"已翻译 · 请检查","Translate · ":"翻译 · ","English translation pending":"等待英文翻译","Machine translation · review recommended":"机器翻译 · 建议检查","Mathematical wording should be checked against the original source.":"数学表述应与原始来源核对。","PROBLEM VIEW":"题目视图","PROBLEM STATEMENT":"题目陈述","SOURCE":"来源","DIFFICULTY":"难度","FIT":"匹配度","Close":"关闭","Close problem":"关闭题目","Attempted":"已尝试","Solved ✓":"已解决 ✓","Hide extracted answer":"隐藏提取的答案","Reveal extracted answer":"显示提取的答案","Dataset source":"数据集来源","Not measured":"尚未衡量","Strong":"强","Developing":"发展中","Unknown":"未知","All":"全部","Close report dialog":"关闭报告窗口","Report information":"报告信息","Help us keep problem information accurate.":"帮助我们确保题目信息准确。","CURRENT INFORMATION":"当前信息","WHAT'S WRONG?":"哪里有问题？","SUGGESTED CORRECTION":"建议修改","Optional":"可选","Cancel":"取消","THANK YOU":"谢谢","Report submitted":"报告已提交","Your correction has been saved and will be reviewed for accuracy.":"你的修改建议已保存，将进行准确性审核。","Tell us what should be changed...":"请告诉我们需要修改的内容...","Please enter a suggested correction.":"请输入修改建议。","Submit report":"提交报告","Submitting...":"正在提交...","Wrong competition":"竞赛信息错误","Wrong year":"年份错误","Wrong problem number":"题号错误","Wrong problem":"题目错误","Other":"其他","Current overall rating snapshot":"当前综合评分快照","Recorded performance history":"已记录的表现历史","One current snapshot · no history available":"当前快照 · 暂无历史记录","No progression data available.":"没有可用的进度数据。","ADAPTIVE TRAINING PATH":"自适应训练路径","Recommended Problems":"推荐题目","Ranked using skill-priority and difficulty-fit signals":"根据能力优先级和难度匹配度排序","No recommendations match the current filter.":"没有符合当前筛选条件的推荐。","View problem":"查看题目","Mathematics":"数学","Olympiad problem":"奥赛题目","A useful problem for measuring a skill we have not assessed yet.":"一道有助于衡量尚未评估能力的题目。","An excellent match for your current level and training zone.":"非常适合你当前水平和训练区间。","Fits your current training zone and gives you a useful next challenge.":"符合你当前的训练区间，并提供有价值的下一项挑战。","A strong difficulty match for your current level.":"难度与你当前水平非常匹配。","A little more challenging than usual, making it useful for progression.":"比平时稍有挑战，有助于进步。","Recommended with high confidence based on your current profile.":"根据当前档案，高置信度推荐。","Selected as part of your personalized training path.":"作为个性化训练路径的一部分而选中。"
  },
  ru: {
    "Home":"Главная","Platform":"Платформа","How it works":"Как это работает","FAQ":"Вопросы и ответы","About":"О проекте","Founder":"Основатель","Contact owner":"Связаться с владельцем","Log in":"Войти","Sign up":"Регистрация",
    "A focused space for mathematical growth":"Пространство для развития математических навыков","Think deeper.":"Думай глубже.","Go further.":"Иди дальше.","Olympiad Intelligence helps students explore challenging mathematics, understand their skills, and make every practice session count.":"Olympiad Intelligence помогает ученикам изучать сложную математику, понимать свои навыки и получать максимум от каждой тренировки.","Create your account":"Создать аккаунт","I already have an account":"У меня уже есть аккаунт","Practice with purpose":"Тренируйся осознанно","Learn from every problem":"Учись на каждой задаче","PERSONAL RATING":"ЛИЧНЫЙ РЕЙТИНГ","OVR · ILLUSTRATIVE":"OVR · ПРИМЕР","MATHEMATICAL SKILL PROFILE":"ПРОФИЛЬ МАТЕМАТИЧЕСКИХ НАВЫКОВ","NUMBER THEORY":"ТЕОРИЯ ЧИСЕЛ","SKILLS, NOT SHORTCUTS.":"НАВЫКИ, А НЕ СУЕТА.","Built around your progress":"Создано вокруг твоего прогресса",
    "THE PLATFORM":"ПЛАТФОРМА","A better way to approach":"Новый подход к","every challenge.":"каждой задаче.","Understand your strengths":"Узнай свои сильные стороны","Build a personal picture of your mathematical skills across algebra, geometry, number theory, proof, and more.":"Получи личную картину своих математических навыков в алгебре, геометрии, теории чисел, доказательствах и других областях.","Find your next problem":"Найди следующую задачу","Explore an olympiad problem bank by topic, competition, and estimated difficulty.":"Изучай банк олимпиадных задач по теме, соревнованию и предполагаемой сложности.","Make progress visible":"Сделай прогресс заметным","Record your practice, follow your progress, and develop a player card that reflects your work.":"Записывай тренировки, отслеживай прогресс и создавай карточку, отражающую твою работу.",
    "HOW IT WORKS":"КАК ЭТО РАБОТАЕТ","Small steps.":"Небольшие шаги.","Meaningful progress.":"Значимый прогресс.","Register with an email address and verify it. Your personal workspace keeps your attempts and progress separate.":"Зарегистрируйся с помощью электронной почты и подтверди её. Личное пространство хранит твои попытки и прогресс отдельно.","Choose a problem":"Выбери задачу","Explore the problem bank and find tasks by subject, competition, and estimated difficulty.":"Изучай банк задач и находи задания по предмету, соревнованию и предполагаемой сложности.","Record and reflect":"Записывай и анализируй","Mark problems as solved or attempted. Your profile summarizes the practice evidence collected over time.":"Отмечай задачи как решённые или предпринятые. Профиль суммирует накопленные со временем данные о тренировках.","Ratings are estimates, not official results. They become more informative as you record more practice.":"Рейтинги являются оценками, а не официальными результатами. Чем больше тренировок ты записываешь, тем полезнее они становятся.",
    "QUESTIONS":"ВОПРОСЫ","Good to":"Полезно","know.":"знать.","Is the rating an official olympiad score?":"Рейтинг — официальный результат олимпиады?","No. It is an internal practice indicator based on recorded activity and the platform's current methodology. It is not an official contest result and should not be used to compare students as if it were an exam grade.":"Нет. Это внутренний показатель тренировок, основанный на записанной активности и текущей методике платформы. Это не официальный результат соревнования, и его не следует использовать для сравнения учеников как экзаменационную оценку.","How does my profile change?":"Как меняется мой профиль?","When you record a problem as solved or attempted, the platform associates it with a mathematical skill area and updates the related practice indicators. The estimate is limited by the quality and amount of available data.":"Когда ты отмечаешь задачу как решённую или предпринятую, платформа связывает её с математическим навыком и обновляет соответствующие показатели. Оценка зависит от качества и количества доступных данных.","Are all problems available in English?":"Все задачи доступны на английском?","Not necessarily. Some problems remain in their source language, and machine-translated material is labelled so students know that the wording may need checking against the original.":"Не обязательно. Некоторые задачи остаются на исходном языке, а машинный перевод помечается, чтобы ученики знали о необходимости сверки с оригиналом.","Can other students see my account?":"Могут ли другие ученики видеть мой аккаунт?","The current workspace is private to the signed-in account. The platform does not currently publish a public student leaderboard or public student profile.":"Текущее рабочее пространство закрыто для вошедшего в аккаунт пользователя. Платформа пока не публикует открытые рейтинги или профили учеников.","What if I forget my password?":"Что делать, если я забыл пароль?","Use the Forgot password link on the sign-in screen. A password reset link will be sent to the verified email address associated with the account.":"Используй ссылку «Забыли пароль?» на экране входа. Ссылка для сброса пароля будет отправлена на подтверждённую почту аккаунта.","Does Olympiad Intelligence replace teachers or official sources?":"Заменяет ли Olympiad Intelligence учителей или официальные источники?","No. It is a practice and reflection tool. Always check official competition materials and ask a teacher when a problem statement, translation, or explanation is unclear.":"Нет. Это инструмент для тренировок и анализа. Всегда проверяй официальные материалы соревнований и обращайся к учителю, если условие, перевод или объяснение непонятны.",
    "ABOUT THE PROJECT / 01":"О ПРОЕКТЕ / 01","A more intelligent way to approach mathematical olympiads.":"Более интеллектуальный подход к математическим олимпиадам.","MATHEMATICS":"МАТЕМАТИКА","DATA & AI":"ДАННЫЕ И ИИ","PROBLEM SOLVING":"РЕШЕНИЕ ЗАДАЧ","FOUNDER / BUILDER":"ОСНОВАТЕЛЬ / РАЗРАБОТЧИК","THE PERSON BEHIND THE PROJECT / 02":"ЧЕЛОВЕК ЗА ПРОЕКТОМ / 02","The story behind":"История","the idea.":"идеи.","Founder & Developer":"Основатель и разработчик","BUILT WITH CURIOSITY":"СОЗДАНО ИЗ ЛЮБОПЫТСТВА","BAKU, AZERBAIJAN":"БАКУ, АЗЕРБАЙДЖАН",
    "DATA & PRIVACY":"ДАННЫЕ И КОНФИДЕНЦИАЛЬНОСТЬ","Privacy Policy":"Политика конфиденциальности","Last updated: 29 November 2026":"Обновлено: 29 ноября 2026 года","SERVICE RULES":"ПРАВИЛА СЕРВИСА","Terms of Service":"Условия использования","GET IN TOUCH":"СВЯЗАТЬСЯ","For questions, feedback, or support, you can reach the project owner through the contact details below.":"По вопросам, отзывам и поддержке можно связаться с владельцем проекта по указанным ниже контактам.","EMAIL":"ЭЛЕКТРОННАЯ ПОЧТА","PHONE":"ТЕЛЕФОН","Privacy":"Конфиденциальность","Terms":"Условия","Back to top ↑":"Наверх ↑",
    "← Back to website":"← Вернуться на сайт","← Back to sign in":"← Вернуться ко входу","YOUR PERSONAL MATHEMATICS PROFILE":"ТВОЙ ЛИЧНЫЙ МАТЕМАТИЧЕСКИЙ ПРОФИЛЬ","Make progress measurable.":"Сделай прогресс измеримым.","Forgot your password?":"Забыли пароль?","Choose a new password.":"Выбери новый пароль.","Verify your email.":"Подтверди почту.","Welcome back.":"С возвращением.","Create your own workspace. Your practice history, skill ratings, and player card belong to your account.":"Создай своё рабочее пространство. История тренировок, рейтинги навыков и карточка принадлежат твоему аккаунту.","Enter the email address connected to your account. We will send a reset link if a verified account matches.":"Введи адрес почты, связанный с аккаунтом. Если найдётся подтверждённый аккаунт, мы отправим ссылку для сброса.","Choose a new password for your Olympiad Intelligence account.":"Выбери новый пароль для аккаунта Olympiad Intelligence.","Enter the email address you used to register and we will resend the verification link if needed.":"Введи адрес, который использовал при регистрации, и мы повторно отправим ссылку подтверждения, если нужно.","Sign in to continue your personalized olympiad training.":"Войди, чтобы продолжить персональную подготовку к олимпиадам.","Email address":"Адрес электронной почты","Password":"Пароль","New password":"Новый пароль","Your name":"Твоё имя","How should we call you?":"Как к тебе обращаться?","Your password":"Твой пароль","At least 10 characters":"Не менее 10 символов","Show password":"Показать пароль","Hide password":"Скрыть пароль","Forgot password?":"Забыли пароль?","Resend verification email":"Повторно отправить письмо подтверждения","Send reset link":"Отправить ссылку сброса","Save new password":"Сохранить новый пароль","Resend verification":"Повторить подтверждение","Please wait…":"Подожди…","Create account":"Создать аккаунт","Sign in":"Войти","Your data is kept separate from other student profiles.":"Твои данные хранятся отдельно от профилей других учеников.",
    "YOUR MATHEMATICS WORKSPACE":"ТВОЁ МАТЕМАТИЧЕСКОЕ ПРОСТРАНСТВО","Overview":"Обзор","Problem bank":"Банк задач","My card":"Моя карточка","Log out ↗":"Выйти ↗","Explore your skills, build a problem-solving record, and let your profile reflect the work you put in.":"Изучай свои навыки, веди историю решения задач и отражай свою работу в профиле.","OVERALL RATING":"ОБЩИЙ РЕЙТИНГ","PROBLEMS SOLVED":"РЕШЕНО ЗАДАЧ","ATTEMPTS RECORDED":"ЗАПИСАНО ПОПЫТОК","SKILLS MEASURED":"ОЦЕНЕНО НАВЫКОВ","Marked as solved in your profile":"Отмечено как решённое в профиле","Unique problems attempted":"Уникальных задач предпринято","Domains with recorded practice":"Области с записями тренировок","SKILL MATRIX":"МАТРИЦА НАВЫКОВ","Your mathematical profile":"Твой математический профиль","View player card ↗":"Посмотреть карточку ↗","YOUR NEXT STEP":"ТВОЙ СЛЕДУЮЩИЙ ШАГ","One good problem at a time.":"По одной хорошей задаче за раз.","Practice across algebra, geometry, number theory, proof, and more. Every recorded attempt shapes your personal rating.":"Тренируй алгебру, геометрию, теорию чисел, доказательства и многое другое. Каждая записанная попытка влияет на твой рейтинг.","Explore the problem bank ↗":"Открыть банк задач ↗","Personal practice · Mathematical thinking · Progress over time":"Личные тренировки · Математическое мышление · Прогресс со временем","YOUR PLAYER IDENTITY":"ТВОЯ ИГРОВАЯ КАРТОЧКА","MathNet player card":"Карточка игрока MathNet","Built from your own recorded practice. It changes as your skill ratings develop.":"Создана на основе твоих тренировок и меняется по мере развития навыков.","↓ Download card":"↓ Скачать карточку","About this rating":"Об этом рейтинге","Hide card details −":"Скрыть детали карточки −","How the card is calculated +":"Как рассчитывается карточка +","PERSONALIZED PROBLEM BANK":"ПЕРСОНАЛЬНЫЙ БАНК ЗАДАЧ","Find your next challenge.":"Найди следующий вызов.","Each account gets its own practice order and its own rating history.":"У каждого аккаунта свой порядок тренировок и история рейтинга.","Search problems":"Поиск задач","Filter by domain":"Фильтр по области","All domains":"Все области","No problems found.":"Задачи не найдены.","No unseen problems match yet.":"Пока нет подходящих новых задач.","Open problem":"Открыть задачу","Load more problems":"Загрузить ещё задачи","Loading…":"Загрузка…","English":"Английский","Translated · review":"Переведено · проверь","Translate · ":"Перевести · ","English translation pending":"Ожидается перевод на английский","Machine translation · review recommended":"Машинный перевод · рекомендуется проверка","Mathematical wording should be checked against the original source.":"Математическую формулировку следует сверить с оригиналом.","PROBLEM VIEW":"ПРОСМОТР ЗАДАЧИ","PROBLEM STATEMENT":"УСЛОВИЕ ЗАДАЧИ","SOURCE":"ИСТОЧНИК","DIFFICULTY":"СЛОЖНОСТЬ","FIT":"СООТВЕТСТВИЕ","Close":"Закрыть","Close problem":"Закрыть задачу","Attempted":"Предпринята","Solved ✓":"Решена ✓","Hide extracted answer":"Скрыть извлечённый ответ","Reveal extracted answer":"Показать извлечённый ответ","Dataset source":"Источник набора данных","Not measured":"Не измерено","Strong":"Сильный","Developing":"Развивается","Unknown":"Неизвестно","All":"Все","Close report dialog":"Закрыть окно отчёта","Report information":"Сообщить об информации","Help us keep problem information accurate.":"Помоги нам поддерживать точность информации о задачах.","CURRENT INFORMATION":"ТЕКУЩАЯ ИНФОРМАЦИЯ","WHAT'S WRONG?":"ЧТО НЕ ТАК?","SUGGESTED CORRECTION":"ПРЕДЛАГАЕМОЕ ИСПРАВЛЕНИЕ","Optional":"Необязательно","Cancel":"Отмена","THANK YOU":"СПАСИБО","Report submitted":"Отчёт отправлен","Your correction has been saved and will be reviewed for accuracy.":"Исправление сохранено и будет проверено.","Tell us what should be changed...":"Напиши, что нужно изменить...","Please enter a suggested correction.":"Введи предлагаемое исправление.","Submit report":"Отправить отчёт","Submitting...":"Отправка...","Wrong competition":"Неверное соревнование","Wrong year":"Неверный год","Wrong problem number":"Неверный номер задачи","Wrong problem":"Неверная задача","Other":"Другое","Current overall rating snapshot":"Текущий снимок общего рейтинга","Recorded performance history":"История записанных результатов","One current snapshot · no history available":"Один текущий снимок · история отсутствует","No progression data available.":"Данные о прогрессе отсутствуют.","ADAPTIVE TRAINING PATH":"АДАПТИВНЫЙ ПУТЬ ТРЕНИРОВОК","Recommended Problems":"Рекомендуемые задачи","Ranked using skill-priority and difficulty-fit signals":"Ранжировано по приоритету навыков и соответствию сложности","No recommendations match the current filter.":"Нет рекомендаций, соответствующих текущему фильтру.","View problem":"Посмотреть задачу","Mathematics":"Математика","Olympiad problem":"Олимпиадная задача","A useful problem for measuring a skill we have not assessed yet.":"Полезная задача для оценки навыка, который мы ещё не измеряли.","An excellent match for your current level and training zone.":"Отлично подходит твоему уровню и тренировочной зоне.","Fits your current training zone and gives you a useful next challenge.":"Соответствует твоей тренировочной зоне и даёт полезный следующий вызов.","A strong difficulty match for your current level.":"Хорошо подходит по сложности к твоему уровню.","A little more challenging than usual, making it useful for progression.":"Немного сложнее обычного, что полезно для развития.","Recommended with high confidence based on your current profile.":"Рекомендовано с высокой уверенностью на основе твоего профиля.","Selected as part of your personalized training path.":"Выбрано как часть персонального пути тренировок."
  },
  fr: {
    "Home":"Accueil","Platform":"Plateforme","How it works":"Fonctionnement","FAQ":"FAQ","About":"À propos","Founder":"Fondateur","Contact owner":"Contacter le responsable","Log in":"Connexion","Sign up":"S’inscrire",
    "A focused space for mathematical growth":"Un espace dédié à la progression en mathématiques","Think deeper.":"Réfléchissez plus loin.","Go further.":"Allez plus loin.","Olympiad Intelligence helps students explore challenging mathematics, understand their skills, and make every practice session count.":"Olympiad Intelligence aide les élèves à explorer des mathématiques stimulantes, à comprendre leurs compétences et à tirer le meilleur de chaque séance.","Create your account":"Créer votre compte","I already have an account":"J’ai déjà un compte","Practice with purpose":"S’entraîner avec un objectif","Learn from every problem":"Apprendre de chaque problème","PERSONAL RATING":"NOTE PERSONNELLE","OVR · ILLUSTRATIVE":"OVR · EXEMPLE","MATHEMATICAL SKILL PROFILE":"PROFIL DE COMPÉTENCES MATHÉMATIQUES","NUMBER THEORY":"THÉORIE DES NOMBRES","SKILLS, NOT SHORTCUTS.":"DES COMPÉTENCES, PAS DES RACCOURCIS.","Built around your progress":"Conçu autour de vos progrès",
    "THE PLATFORM":"LA PLATEFORME","A better way to approach":"Une meilleure façon d’aborder","every challenge.":"chaque défi.","Understand your strengths":"Comprendre vos points forts","Build a personal picture of your mathematical skills across algebra, geometry, number theory, proof, and more.":"Obtenez une vue personnelle de vos compétences en algèbre, géométrie, théorie des nombres, démonstration et plus encore.","Find your next problem":"Trouver votre prochain problème","Explore an olympiad problem bank by topic, competition, and estimated difficulty.":"Explorez une banque de problèmes olympiques par thème, concours et difficulté estimée.","Make progress visible":"Rendre les progrès visibles","Record your practice, follow your progress, and develop a player card that reflects your work.":"Enregistrez vos entraînements, suivez vos progrès et créez une carte qui reflète votre travail.",
    "HOW IT WORKS":"FONCTIONNEMENT","Small steps.":"De petites étapes.","Meaningful progress.":"Des progrès significatifs.","Register with an email address and verify it. Your personal workspace keeps your attempts and progress separate.":"Inscrivez-vous avec une adresse e-mail et vérifiez-la. Votre espace personnel conserve séparément vos tentatives et vos progrès.","Choose a problem":"Choisir un problème","Explore the problem bank and find tasks by subject, competition, and estimated difficulty.":"Explorez la banque et trouvez des exercices par matière, concours et difficulté estimée.","Record and reflect":"Enregistrer et réfléchir","Mark problems as solved or attempted. Your profile summarizes the practice evidence collected over time.":"Marquez les problèmes comme résolus ou tentés. Votre profil résume les données d’entraînement accumulées au fil du temps.","Ratings are estimates, not official results. They become more informative as you record more practice.":"Les notes sont des estimations, pas des résultats officiels. Elles deviennent plus pertinentes à mesure que vous enregistrez vos entraînements.",
    "QUESTIONS":"QUESTIONS","Good to":"Bon à","know.":"savoir.","Is the rating an official olympiad score?":"La note est-elle un résultat officiel d’olympiade ?","No. It is an internal practice indicator based on recorded activity and the platform's current methodology. It is not an official contest result and should not be used to compare students as if it were an exam grade.":"Non. Il s’agit d’un indicateur interne basé sur l’activité enregistrée et la méthode actuelle de la plateforme. Ce n’est pas un résultat officiel et il ne doit pas servir à comparer les élèves comme une note d’examen.","How does my profile change?":"Comment mon profil évolue-t-il ?","When you record a problem as solved or attempted, the platform associates it with a mathematical skill area and updates the related practice indicators. The estimate is limited by the quality and amount of available data.":"Lorsqu’un problème est marqué comme résolu ou tenté, la plateforme l’associe à un domaine mathématique et actualise les indicateurs correspondants. L’estimation dépend de la qualité et de la quantité des données disponibles.","Are all problems available in English?":"Tous les problèmes sont-ils disponibles en anglais ?","Not necessarily. Some problems remain in their source language, and machine-translated material is labelled so students know that the wording may need checking against the original.":"Pas nécessairement. Certains problèmes restent dans leur langue d’origine et les traductions automatiques sont signalées afin que les élèves sachent qu’il faut parfois vérifier le texte original.","Can other students see my account?":"Les autres élèves peuvent-ils voir mon compte ?","The current workspace is private to the signed-in account. The platform does not currently publish a public student leaderboard or public student profile.":"L’espace actuel est privé pour le compte connecté. La plateforme ne publie actuellement ni classement public ni profil public d’élève.","What if I forget my password?":"Que faire si j’oublie mon mot de passe ?","Use the Forgot password link on the sign-in screen. A password reset link will be sent to the verified email address associated with the account.":"Utilisez le lien « Mot de passe oublié » sur l’écran de connexion. Un lien de réinitialisation sera envoyé à l’adresse e-mail vérifiée du compte.","Does Olympiad Intelligence replace teachers or official sources?":"Olympiad Intelligence remplace-t-il les enseignants ou les sources officielles ?","No. It is a practice and reflection tool. Always check official competition materials and ask a teacher when a problem statement, translation, or explanation is unclear.":"Non. C’est un outil d’entraînement et de réflexion. Consultez toujours les documents officiels et demandez conseil à un enseignant si un énoncé, une traduction ou une explication n’est pas clair.",
    "ABOUT THE PROJECT / 01":"À PROPOS DU PROJET / 01","A more intelligent way to approach mathematical olympiads.":"Une approche plus intelligente des olympiades mathématiques.","MATHEMATICS":"MATHÉMATIQUES","DATA & AI":"DONNÉES ET IA","PROBLEM SOLVING":"RÉSOLUTION DE PROBLÈMES","FOUNDER / BUILDER":"FONDATEUR / CRÉATEUR","THE PERSON BEHIND THE PROJECT / 02":"LA PERSONNE DERRIÈRE LE PROJET / 02","The story behind":"L’histoire derrière","the idea.":"l’idée.","Founder & Developer":"Fondateur et développeur","BUILT WITH CURIOSITY":"CONÇU AVEC CURIOSITÉ","BAKU, AZERBAIJAN":"BAKOU, AZERBAÏDJAN",
    "DATA & PRIVACY":"DONNÉES ET CONFIDENTIALITÉ","Privacy Policy":"Politique de confidentialité","Last updated: 29 November 2026":"Dernière mise à jour : 29 novembre 2026","SERVICE RULES":"RÈGLES DU SERVICE","Terms of Service":"Conditions d’utilisation","GET IN TOUCH":"PRENDRE CONTACT","For questions, feedback, or support, you can reach the project owner through the contact details below.":"Pour toute question, remarque ou demande d’assistance, contactez le responsable du projet grâce aux coordonnées ci-dessous.","EMAIL":"E-MAIL","PHONE":"TÉLÉPHONE","Privacy":"Confidentialité","Terms":"Conditions","Back to top ↑":"Retour en haut ↑",
    "← Back to website":"← Retour au site","← Back to sign in":"← Retour à la connexion","YOUR PERSONAL MATHEMATICS PROFILE":"VOTRE PROFIL MATHÉMATIQUE PERSONNEL","Make progress measurable.":"Rendez vos progrès mesurables.","Forgot your password?":"Mot de passe oublié ?","Choose a new password.":"Choisissez un nouveau mot de passe.","Verify your email.":"Vérifiez votre e-mail.","Welcome back.":"Bon retour.","Create your own workspace. Your practice history, skill ratings, and player card belong to your account.":"Créez votre espace personnel. Votre historique, vos notes de compétences et votre carte vous appartiennent.","Enter the email address connected to your account. We will send a reset link if a verified account matches.":"Saisissez l’adresse e-mail liée à votre compte. Un lien sera envoyé si un compte vérifié correspond.","Choose a new password for your Olympiad Intelligence account.":"Choisissez un nouveau mot de passe pour votre compte Olympiad Intelligence.","Enter the email address you used to register and we will resend the verification link if needed.":"Saisissez l’adresse utilisée lors de l’inscription et nous renverrons le lien de vérification si nécessaire.","Sign in to continue your personalized olympiad training.":"Connectez-vous pour poursuivre votre entraînement personnalisé aux olympiades.","Email address":"Adresse e-mail","Password":"Mot de passe","New password":"Nouveau mot de passe","Your name":"Votre nom","How should we call you?":"Comment devons-nous vous appeler ?","Your password":"Votre mot de passe","At least 10 characters":"Au moins 10 caractères","Show password":"Afficher le mot de passe","Hide password":"Masquer le mot de passe","Forgot password?":"Mot de passe oublié ?","Resend verification email":"Renvoyer l’e-mail de vérification","Send reset link":"Envoyer le lien de réinitialisation","Save new password":"Enregistrer le nouveau mot de passe","Resend verification":"Renvoyer la vérification","Please wait…":"Veuillez patienter…","Create account":"Créer un compte","Sign in":"Se connecter","Your data is kept separate from other student profiles.":"Vos données restent séparées des profils des autres élèves.",
    "YOUR MATHEMATICS WORKSPACE":"VOTRE ESPACE DE TRAVAIL MATHÉMATIQUE","Overview":"Aperçu","Problem bank":"Banque de problèmes","My card":"Ma carte","Log out ↗":"Se déconnecter ↗","Explore your skills, build a problem-solving record, and let your profile reflect the work you put in.":"Explorez vos compétences, constituez un historique de résolution et laissez votre profil refléter vos efforts.","OVERALL RATING":"NOTE GLOBALE","PROBLEMS SOLVED":"PROBLÈMES RÉSOLUS","ATTEMPTS RECORDED":"TENTATIVES ENREGISTRÉES","SKILLS MEASURED":"COMPÉTENCES ÉVALUÉES","Marked as solved in your profile":"Marqués comme résolus dans votre profil","Unique problems attempted":"Problèmes uniques tentés","Domains with recorded practice":"Domaines avec entraînement enregistré","SKILL MATRIX":"MATRICE DES COMPÉTENCES","Your mathematical profile":"Votre profil mathématique","View player card ↗":"Voir la carte ↗","YOUR NEXT STEP":"VOTRE PROCHAINE ÉTAPE","One good problem at a time.":"Un bon problème à la fois.","Practice across algebra, geometry, number theory, proof, and more. Every recorded attempt shapes your personal rating.":"Entraînez-vous en algèbre, géométrie, théorie des nombres, démonstration et plus encore. Chaque tentative enregistrée façonne votre note personnelle.","Explore the problem bank ↗":"Explorer la banque de problèmes ↗","Personal practice · Mathematical thinking · Progress over time":"Entraînement personnel · Esprit mathématique · Progrès dans le temps","YOUR PLAYER IDENTITY":"VOTRE IDENTITÉ DE JOUEUR","MathNet player card":"Carte de joueur MathNet","Built from your own recorded practice. It changes as your skill ratings develop.":"Créée à partir de vos entraînements enregistrés, elle évolue avec vos compétences.","↓ Download card":"↓ Télécharger la carte","About this rating":"À propos de cette note","Hide card details −":"Masquer les détails de la carte −","How the card is calculated +":"Comment la carte est calculée +","PERSONALIZED PROBLEM BANK":"BANQUE DE PROBLÈMES PERSONNALISÉE","Find your next challenge.":"Trouvez votre prochain défi.","Each account gets its own practice order and its own rating history.":"Chaque compte possède son propre ordre d’entraînement et son historique de notes.","Search problems":"Rechercher des problèmes","Filter by domain":"Filtrer par domaine","All domains":"Tous les domaines","No problems found.":"Aucun problème trouvé.","No unseen problems match yet.":"Aucun nouveau problème correspondant pour le moment.","Open problem":"Ouvrir le problème","Load more problems":"Charger plus de problèmes","Loading…":"Chargement…","English":"Anglais","Translated · review":"Traduit · à vérifier","Translate · ":"Traduire · ","English translation pending":"Traduction anglaise en attente","Machine translation · review recommended":"Traduction automatique · vérification recommandée","Mathematical wording should be checked against the original source.":"La formulation mathématique doit être vérifiée à partir de la source originale.","PROBLEM VIEW":"VUE DU PROBLÈME","PROBLEM STATEMENT":"ÉNONCÉ DU PROBLÈME","SOURCE":"SOURCE","DIFFICULTY":"DIFFICULTÉ","FIT":"ADÉQUATION","Close":"Fermer","Close problem":"Fermer le problème","Attempted":"Tenté","Solved ✓":"Résolu ✓","Hide extracted answer":"Masquer la réponse extraite","Reveal extracted answer":"Afficher la réponse extraite","Dataset source":"Source du jeu de données","Not measured":"Non mesuré","Strong":"Fort","Developing":"En développement","Unknown":"Inconnu","All":"Tous","Close report dialog":"Fermer la fenêtre de signalement","Report information":"Signaler une information","Help us keep problem information accurate.":"Aidez-nous à maintenir l’exactitude des informations sur les problèmes.","CURRENT INFORMATION":"INFORMATIONS ACTUELLES","WHAT'S WRONG?":"QU’EST-CE QUI NE VA PAS ?","SUGGESTED CORRECTION":"CORRECTION SUGGÉRÉE","Optional":"Facultatif","Cancel":"Annuler","THANK YOU":"MERCI","Report submitted":"Signalement envoyé","Your correction has been saved and will be reviewed for accuracy.":"Votre correction a été enregistrée et sera vérifiée.","Tell us what should be changed...":"Indiquez ce qui doit être modifié...","Please enter a suggested correction.":"Veuillez saisir une correction proposée.","Submit report":"Envoyer le signalement","Submitting...":"Envoi en cours...","Wrong competition":"Compétition incorrecte","Wrong year":"Année incorrecte","Wrong problem number":"Numéro de problème incorrect","Wrong problem":"Problème incorrect","Other":"Autre","Current overall rating snapshot":"Aperçu de la note globale actuelle","Recorded performance history":"Historique des performances enregistrées","One current snapshot · no history available":"Un aperçu actuel · aucun historique disponible","No progression data available.":"Aucune donnée de progression disponible.","ADAPTIVE TRAINING PATH":"PARCOURS D’ENTRAÎNEMENT ADAPTATIF","Recommended Problems":"Problèmes recommandés","Ranked using skill-priority and difficulty-fit signals":"Classés selon la priorité des compétences et l’adéquation de difficulté","No recommendations match the current filter.":"Aucune recommandation ne correspond au filtre actuel.","View problem":"Voir le problème","Mathematics":"Mathématiques","Olympiad problem":"Problème d’olympiade","A useful problem for measuring a skill we have not assessed yet.":"Un problème utile pour mesurer une compétence que nous n’avons pas encore évaluée.","An excellent match for your current level and training zone.":"Un excellent choix pour votre niveau et votre zone d’entraînement.","Fits your current training zone and gives you a useful next challenge.":"Correspond à votre zone d’entraînement et propose un défi utile.","A strong difficulty match for your current level.":"Une difficulté bien adaptée à votre niveau actuel.","A little more challenging than usual, making it useful for progression.":"Un peu plus difficile que d’habitude, ce qui favorise la progression.","Recommended with high confidence based on your current profile.":"Recommandé avec une grande confiance selon votre profil actuel.","Selected as part of your personalized training path.":"Sélectionné dans votre parcours d’entraînement personnalisé."
  },
  de: {
    "Home":"Startseite","Platform":"Plattform","How it works":"So funktioniert es","FAQ":"FAQ","About":"Über uns","Founder":"Gründer","Contact owner":"Kontakt zum Betreiber","Log in":"Anmelden","Sign up":"Registrieren",
    "A focused space for mathematical growth":"Ein fokussierter Raum für mathematische Entwicklung","Think deeper.":"Denke gründlicher.","Go further.":"Komm weiter.","Olympiad Intelligence helps students explore challenging mathematics, understand their skills, and make every practice session count.":"Olympiad Intelligence hilft Lernenden, anspruchsvolle Mathematik zu entdecken, ihre Fähigkeiten zu verstehen und jede Übungseinheit sinnvoll zu nutzen.","Create your account":"Konto erstellen","I already have an account":"Ich habe bereits ein Konto","Practice with purpose":"Mit Ziel üben","Learn from every problem":"Aus jeder Aufgabe lernen","PERSONAL RATING":"PERSÖNLICHE BEWERTUNG","OVR · ILLUSTRATIVE":"OVR · BEISPIEL","MATHEMATICAL SKILL PROFILE":"MATHEMATISCHES FÄHIGKEITSPROFIL","NUMBER THEORY":"ZAHLENTHEORIE","SKILLS, NOT SHORTCUTS.":"FÄHIGKEITEN STATT ABKÜRZUNGEN.","Built around your progress":"An deinem Fortschritt ausgerichtet",
    "THE PLATFORM":"DIE PLATTFORM","A better way to approach":"Ein besserer Ansatz für","every challenge.":"jede Herausforderung.","Understand your strengths":"Stärken erkennen","Build a personal picture of your mathematical skills across algebra, geometry, number theory, proof, and more.":"Erstelle ein persönliches Bild deiner mathematischen Fähigkeiten in Algebra, Geometrie, Zahlentheorie, Beweisen und weiteren Bereichen.","Find your next problem":"Finde deine nächste Aufgabe","Explore an olympiad problem bank by topic, competition, and estimated difficulty.":"Entdecke eine Olympiaden-Aufgabensammlung nach Thema, Wettbewerb und geschätztem Schwierigkeitsgrad.","Make progress visible":"Fortschritt sichtbar machen","Record your practice, follow your progress, and develop a player card that reflects your work.":"Dokumentiere dein Üben, verfolge deinen Fortschritt und entwickle eine Spielerkarte, die deine Arbeit widerspiegelt.",
    "HOW IT WORKS":"SO FUNKTIONIERT ES","Small steps.":"Kleine Schritte.","Meaningful progress.":"Bedeutender Fortschritt.","Register with an email address and verify it. Your personal workspace keeps your attempts and progress separate.":"Registriere dich mit einer E-Mail-Adresse und bestätige sie. Dein persönlicher Arbeitsbereich speichert Versuche und Fortschritt getrennt.","Choose a problem":"Aufgabe auswählen","Explore the problem bank and find tasks by subject, competition, and estimated difficulty.":"Durchsuche die Aufgabensammlung nach Fachgebiet, Wettbewerb und geschätztem Schwierigkeitsgrad.","Record and reflect":"Dokumentieren und reflektieren","Mark problems as solved or attempted. Your profile summarizes the practice evidence collected over time.":"Markiere Aufgaben als gelöst oder versucht. Dein Profil fasst die über die Zeit gesammelten Übungsdaten zusammen.","Ratings are estimates, not official results. They become more informative as you record more practice.":"Bewertungen sind Schätzungen, keine offiziellen Ergebnisse. Mit mehr Übungsaufzeichnungen werden sie aussagekräftiger.",
    "QUESTIONS":"FRAGEN","Good to":"Gut zu","know.":"wissen.","Is the rating an official olympiad score?":"Ist die Bewertung ein offizielles Olympiadenergebnis?","No. It is an internal practice indicator based on recorded activity and the platform's current methodology. It is not an official contest result and should not be used to compare students as if it were an exam grade.":"Nein. Sie ist ein interner Übungsindikator auf Grundlage aufgezeichneter Aktivitäten und der aktuellen Plattformmethodik. Sie ist kein offizielles Wettbewerbsergebnis und sollte nicht wie eine Prüfungsnote zum Vergleich verwendet werden.","How does my profile change?":"Wie verändert sich mein Profil?","When you record a problem as solved or attempted, the platform associates it with a mathematical skill area and updates the related practice indicators. The estimate is limited by the quality and amount of available data.":"Wenn du eine Aufgabe als gelöst oder versucht markierst, ordnet die Plattform sie einem mathematischen Kompetenzbereich zu und aktualisiert die entsprechenden Übungsindikatoren. Die Schätzung hängt von Qualität und Umfang der verfügbaren Daten ab.","Are all problems available in English?":"Sind alle Aufgaben auf Englisch verfügbar?","Not necessarily. Some problems remain in their source language, and machine-translated material is labelled so students know that the wording may need checking against the original.":"Nicht unbedingt. Einige Aufgaben bleiben in ihrer Ursprungssprache. Maschinelle Übersetzungen sind gekennzeichnet, damit Lernende wissen, dass sie den Originaltext prüfen sollten.","Can other students see my account?":"Können andere Lernende mein Konto sehen?","The current workspace is private to the signed-in account. The platform does not currently publish a public student leaderboard or public student profile.":"Der aktuelle Arbeitsbereich ist nur für das angemeldete Konto sichtbar. Die Plattform veröffentlicht derzeit weder eine öffentliche Rangliste noch öffentliche Schülerprofile.","What if I forget my password?":"Was passiert, wenn ich mein Passwort vergesse?","Use the Forgot password link on the sign-in screen. A password reset link will be sent to the verified email address associated with the account.":"Nutze den Link „Passwort vergessen“ auf der Anmeldeseite. Ein Link zum Zurücksetzen wird an die bestätigte E-Mail-Adresse des Kontos gesendet.","Does Olympiad Intelligence replace teachers or official sources?":"Ersetzt Olympiad Intelligence Lehrkräfte oder offizielle Quellen?","No. It is a practice and reflection tool. Always check official competition materials and ask a teacher when a problem statement, translation, or explanation is unclear.":"Nein. Es ist ein Werkzeug zum Üben und Reflektieren. Prüfe immer offizielle Wettbewerbsunterlagen und frage eine Lehrkraft, wenn Aufgabenstellung, Übersetzung oder Erklärung unklar sind.",
    "ABOUT THE PROJECT / 01":"ÜBER DAS PROJEKT / 01","A more intelligent way to approach mathematical olympiads.":"Ein intelligenterer Ansatz für Mathematikolympiaden.","MATHEMATICS":"MATHEMATIK","DATA & AI":"DATEN UND KI","PROBLEM SOLVING":"PROBLEMLÖSUNG","FOUNDER / BUILDER":"GRÜNDER / ENTWICKLER","THE PERSON BEHIND THE PROJECT / 02":"DIE PERSON HINTER DEM PROJEKT / 02","The story behind":"Die Geschichte hinter","the idea.":"der Idee.","Founder & Developer":"Gründer und Entwickler","BUILT WITH CURIOSITY":"MIT NEUGIER ENTWICKELT","BAKU, AZERBAIJAN":"BAKU, ASERBAIDSCHAN",
    "DATA & PRIVACY":"DATEN UND DATENSCHUTZ","Privacy Policy":"Datenschutzerklärung","Last updated: 29 November 2026":"Zuletzt aktualisiert: 29. November 2026","SERVICE RULES":"NUTZUNGSREGELN","Terms of Service":"Nutzungsbedingungen","GET IN TOUCH":"KONTAKT","For questions, feedback, or support, you can reach the project owner through the contact details below.":"Bei Fragen, Feedback oder Unterstützungsbedarf kannst du den Projektverantwortlichen über die folgenden Kontaktdaten erreichen.","EMAIL":"E-MAIL","PHONE":"TELEFON","Privacy":"Datenschutz","Terms":"Bedingungen","Back to top ↑":"Zurück nach oben ↑",
    "← Back to website":"← Zurück zur Website","← Back to sign in":"← Zurück zur Anmeldung","YOUR PERSONAL MATHEMATICS PROFILE":"DEIN PERSÖNLICHES MATHEMATIKPROFIL","Make progress measurable.":"Mach Fortschritt messbar.","Forgot your password?":"Passwort vergessen?","Choose a new password.":"Wähle ein neues Passwort.","Verify your email.":"Bestätige deine E-Mail.","Welcome back.":"Willkommen zurück.","Create your own workspace. Your practice history, skill ratings, and player card belong to your account.":"Erstelle deinen eigenen Arbeitsbereich. Übungshistorie, Kompetenzbewertungen und Spielerkarte gehören zu deinem Konto.","Enter the email address connected to your account. We will send a reset link if a verified account matches.":"Gib die mit deinem Konto verknüpfte E-Mail-Adresse ein. Wenn ein bestätigtes Konto gefunden wird, senden wir einen Link zum Zurücksetzen.","Choose a new password for your Olympiad Intelligence account.":"Wähle ein neues Passwort für dein Olympiad-Intelligence-Konto.","Enter the email address you used to register and we will resend the verification link if needed.":"Gib die bei der Registrierung verwendete E-Mail-Adresse ein. Bei Bedarf senden wir den Bestätigungslink erneut.","Sign in to continue your personalized olympiad training.":"Melde dich an, um dein personalisiertes Olympiadentraining fortzusetzen.","Email address":"E-Mail-Adresse","Password":"Passwort","New password":"Neues Passwort","Your name":"Dein Name","How should we call you?":"Wie sollen wir dich nennen?","Your password":"Dein Passwort","At least 10 characters":"Mindestens 10 Zeichen","Show password":"Passwort anzeigen","Hide password":"Passwort verbergen","Forgot password?":"Passwort vergessen?","Resend verification email":"Bestätigungs-E-Mail erneut senden","Send reset link":"Link zum Zurücksetzen senden","Save new password":"Neues Passwort speichern","Resend verification":"Bestätigung erneut senden","Please wait…":"Bitte warten…","Create account":"Konto erstellen","Sign in":"Anmelden","Your data is kept separate from other student profiles.":"Deine Daten werden getrennt von anderen Schülerprofilen gespeichert.",
    "YOUR MATHEMATICS WORKSPACE":"DEIN MATHEMATIK-ARBEITSBEREICH","Overview":"Übersicht","Problem bank":"Aufgabensammlung","My card":"Meine Karte","Log out ↗":"Abmelden ↗","Explore your skills, build a problem-solving record, and let your profile reflect the work you put in.":"Entdecke deine Fähigkeiten, dokumentiere gelöste Aufgaben und lass dein Profil deine Arbeit widerspiegeln.","OVERALL RATING":"GESAMTBEWERTUNG","PROBLEMS SOLVED":"GELÖSTE AUFGABEN","ATTEMPTS RECORDED":"ERFASSTE VERSUCHE","SKILLS MEASURED":"GEMESSENE FÄHIGKEITEN","Marked as solved in your profile":"Im Profil als gelöst markiert","Unique problems attempted":"Einzigartige versuchte Aufgaben","Domains with recorded practice":"Bereiche mit erfassten Übungen","SKILL MATRIX":"KOMPETENZMATRIX","Your mathematical profile":"Dein mathematisches Profil","View player card ↗":"Spielerkarte ansehen ↗","YOUR NEXT STEP":"DEIN NÄCHSTER SCHRITT","One good problem at a time.":"Eine gute Aufgabe nach der anderen.","Practice across algebra, geometry, number theory, proof, and more. Every recorded attempt shapes your personal rating.":"Übe Algebra, Geometrie, Zahlentheorie, Beweise und mehr. Jeder erfasste Versuch beeinflusst deine persönliche Bewertung.","Explore the problem bank ↗":"Aufgabensammlung öffnen ↗","Personal practice · Mathematical thinking · Progress over time":"Persönliches Training · Mathematisches Denken · Fortschritt über Zeit","YOUR PLAYER IDENTITY":"DEINE SPIELERIDENTITÄT","MathNet player card":"MathNet-Spielerkarte","Built from your own recorded practice. It changes as your skill ratings develop.":"Sie basiert auf deinen Übungsaufzeichnungen und verändert sich mit deinen Kompetenzen.","↓ Download card":"↓ Karte herunterladen","About this rating":"Über diese Bewertung","Hide card details −":"Kartendetails ausblenden −","How the card is calculated +":"So wird die Karte berechnet +","PERSONALIZED PROBLEM BANK":"PERSONALISIERTE AUFGABENSAMMLUNG","Find your next challenge.":"Finde deine nächste Herausforderung.","Each account gets its own practice order and its own rating history.":"Jedes Konto erhält eine eigene Übungsreihenfolge und Bewertungshistorie.","Search problems":"Aufgaben suchen","Filter by domain":"Nach Bereich filtern","All domains":"Alle Bereiche","No problems found.":"Keine Aufgaben gefunden.","No unseen problems match yet.":"Noch keine passenden neuen Aufgaben.","Open problem":"Aufgabe öffnen","Load more problems":"Weitere Aufgaben laden","Loading…":"Wird geladen…","English":"Englisch","Translated · review":"Übersetzt · prüfen","Translate · ":"Übersetzen · ","English translation pending":"Englische Übersetzung ausstehend","Machine translation · review recommended":"Maschinelle Übersetzung · Prüfung empfohlen","Mathematical wording should be checked against the original source.":"Die mathematische Formulierung sollte mit der Originalquelle verglichen werden.","PROBLEM VIEW":"AUFGABENANSICHT","PROBLEM STATEMENT":"AUFGABENSTELLUNG","SOURCE":"QUELLE","DIFFICULTY":"SCHWIERIGKEIT","FIT":"PASSUNG","Close":"Schließen","Close problem":"Aufgabe schließen","Attempted":"Versucht","Solved ✓":"Gelöst ✓","Hide extracted answer":"Extrahierte Antwort ausblenden","Reveal extracted answer":"Extrahierte Antwort anzeigen","Dataset source":"Datensatzquelle","Not measured":"Nicht gemessen","Strong":"Stark","Developing":"In Entwicklung","Unknown":"Unbekannt","All":"Alle","Close report dialog":"Melde-Dialog schließen","Report information":"Information melden","Help us keep problem information accurate.":"Hilf uns, die Aufgabeninformationen korrekt zu halten.","CURRENT INFORMATION":"AKTUELLE INFORMATION","WHAT'S WRONG?":"WAS IST FALSCH?","SUGGESTED CORRECTION":"VORGESCHLAGENE KORREKTUR","Optional":"Optional","Cancel":"Abbrechen","THANK YOU":"VIELEN DANK","Report submitted":"Meldung gesendet","Your correction has been saved and will be reviewed for accuracy.":"Deine Korrektur wurde gespeichert und wird auf Richtigkeit geprüft.","Tell us what should be changed...":"Beschreibe, was geändert werden soll...","Please enter a suggested correction.":"Bitte gib einen Korrekturvorschlag ein.","Submit report":"Meldung senden","Submitting...":"Wird gesendet...","Wrong competition":"Falscher Wettbewerb","Wrong year":"Falsches Jahr","Wrong problem number":"Falsche Aufgabennummer","Wrong problem":"Falsche Aufgabe","Other":"Sonstiges","Current overall rating snapshot":"Aktuelle Momentaufnahme der Gesamtbewertung","Recorded performance history":"Erfasster Leistungsverlauf","One current snapshot · no history available":"Eine aktuelle Momentaufnahme · kein Verlauf verfügbar","No progression data available.":"Keine Fortschrittsdaten verfügbar.","ADAPTIVE TRAINING PATH":"ADAPTIVER TRAININGSPLAN","Recommended Problems":"Empfohlene Aufgaben","Ranked using skill-priority and difficulty-fit signals":"Sortiert nach Kompetenzpriorität und Schwierigkeitsübereinstimmung","No recommendations match the current filter.":"Keine Empfehlungen entsprechen dem aktuellen Filter.","View problem":"Aufgabe ansehen","Mathematics":"Mathematik","Olympiad problem":"Olympiadenaufgabe","A useful problem for measuring a skill we have not assessed yet.":"Eine nützliche Aufgabe, um eine noch nicht bewertete Fähigkeit zu messen.","An excellent match for your current level and training zone.":"Passt hervorragend zu deinem aktuellen Niveau und Trainingsbereich.","Fits your current training zone and gives you a useful next challenge.":"Passt zu deinem Trainingsbereich und bietet eine sinnvolle nächste Herausforderung.","A strong difficulty match for your current level.":"Ein guter Schwierigkeitsgrad für dein aktuelles Niveau.","A little more challenging than usual, making it useful for progression.":"Etwas anspruchsvoller als üblich und deshalb gut für den Fortschritt.","Recommended with high confidence based on your current profile.":"Auf Grundlage deines aktuellen Profils mit hoher Sicherheit empfohlen.","Selected as part of your personalized training path.":"Als Teil deines persönlichen Trainingsplans ausgewählt."
  }
};


const extraTranslations: Partial<Record<LanguageCode, Dictionary>> = {
  es: {
    "This item is displayed in its source language ({language}). Run the translation step in the setup guide to create an English display text.": "Este elemento se muestra en su idioma original ({language}). Sigue el paso de traducción de la guía de configuración para crear un texto en inglés.",
    "Recorded: ": "Registrado: ",
    "Solved": "Resuelto",
    "Discrete": "Discreta",
    "Combinatorics": "Combinatoria",
    "Calculus": "Cálculo",
    "Discrete mathematics": "Matemáticas discretas",
    "Choose language": "Elegir idioma",
    "Number theory": "Teoría de números",
    "Reasoning": "Razonamiento",
    "Calculation": "Cálculo",
    "Case analysis": "Análisis de casos",
    "Email verified successfully.": "Correo verificado correctamente.",
    "Account created. Check your email to verify your address before signing in.": "Cuenta creada. Revisa tu correo para verificar la dirección antes de iniciar sesión.",
    "Your password has been reset. You can now sign in with your new password.": "Tu contraseña se ha restablecido. Ya puedes iniciar sesión con la nueva contraseña.",
    "Verifying your email": "Verificando tu correo",
    "Checking your verification link…": "Comprobando el enlace de verificación…",
    "Email verification could not be completed.": "No se pudo completar la verificación del correo.",
    "A PERSONAL PRACTICE SPACE · BUILT AROUND MATHEMATICAL THINKING": "UN ESPACIO PERSONAL DE PRÁCTICA · BASADO EN EL PENSAMIENTO MATEMÁTICO",
    "ATTEMPTS": "INTENTOS",
    "Algebra": "Álgebra",
    "Back to sign in": "Volver a iniciar sesión",
    "Back to website": "Volver al sitio web",
    "Continue to your account": "Continuar a tu cuenta",
    "Could not save this attempt.": "No se pudo guardar este intento.",
    "Difficulty estimate": "Dificultad estimada",
    "Download card": "Descargar tarjeta",
    "Email verified": "Correo verificado",
    "Geometry": "Geometría",
    "Go to sign in": "Ir al inicio de sesión",
    "MATHEMATICS · PERSONAL PROFILE": "MATEMÁTICAS · PERFIL PERSONAL",
    "MathNet problem": "Problema de MathNet",
    "New accounts begin with a neutral baseline. Recording a problem as solved or attempted updates the corresponding domain rating. Repeated submissions of the same problem are prevented so one task cannot inflate your score indefinitely.": "Las cuentas nuevas comienzan con una base neutral. Registrar un problema como resuelto o intentado actualiza la puntuación del área correspondiente. Se evitan los envíos repetidos del mismo problema para que una sola tarea no infle la puntuación.",
    "PERSONAL PROFILE": "PERFIL PERSONAL",
    "PROBLEM": "PROBLEMA",
    "Problem figure": "Figura del problema",
    "Proof": "Demostración",
    "Ratings are personal estimates from recorded practice, not official olympiad grades. New profiles begin from a neutral baseline and improve as evidence is collected.": "Las puntuaciones son estimaciones personales basadas en la práctica registrada, no notas oficiales de olimpiada. Los perfiles nuevos parten de una base neutral y mejoran a medida que se recopilan datos.",
    "SAMPLE": "MUESTRA",
    "SOLVED": "RESUELTOS",
    "Saving…": "Guardando…",
    "Search a competition, topic, or statement…": "Buscar una competición, tema o enunciado…",
    "The source does not provide a text statement for this record.": "La fuente no proporciona el enunciado de este registro.",
    "Try another search or remove the domain filter. Your recorded problems remain in your profile history.": "Prueba otra búsqueda o elimina el filtro de área. Los problemas registrados permanecen en el historial de tu perfil.",
    "Verification link unavailable": "Enlace de verificación no disponible",
    "Welcome, ": "Te damos la bienvenida, ",
    "Workspace": "Espacio de trabajo",
    "Your mathematics, in focus.": "Tu matemática, en el centro.",
    "personal practice index": "índice de práctica personal",
    "unknown": "desconocido",
    "unseen matches": "coincidencias nuevas",
    "Olympiad Intelligence is an independent educational technology project exploring how mathematics, programming, and data can make olympiad preparation more structured. It helps students discover problems, reflect on their skills, and make their practice more purposeful. Its indicators are learning tools, not official contest ratings.": "Olympiad Intelligence es un proyecto independiente de tecnología educativa que explora cómo las matemáticas, la programación y los datos pueden estructurar mejor la preparación para olimpiadas. Ayuda a los estudiantes a descubrir problemas, reflexionar sobre sus habilidades y practicar con mayor propósito. Sus indicadores son herramientas de aprendizaje, no puntuaciones oficiales.",
    "Olympiad Intelligence began with a simple observation: finding the right mathematical olympiad problems to practice is not always easy. Students need more than a large collection of questions — they need ways to understand difficulty, recognize patterns in their practice, and see where they can improve.": "Olympiad Intelligence nació de una observación sencilla: no siempre es fácil encontrar los problemas olímpicos adecuados para practicar. Los estudiantes necesitan algo más que una gran colección de preguntas; necesitan comprender la dificultad, reconocer patrones en su práctica y descubrir dónde pueden mejorar.",
    "As a student interested in mathematics, programming, and artificial intelligence, I started building a different kind of practice environment. The project brings these interests together through problem data, analytical tools, and a developing skill model.": "Como estudiante interesado en las matemáticas, la programación y la inteligencia artificial, empecé a crear un entorno de práctica diferente. El proyecto reúne estos intereses mediante datos de problemas, herramientas analíticas y un modelo de habilidades en desarrollo.",
    "It is an independent, evolving project. My aim is to keep learning, testing ideas, and building tools that make mathematical problem-solving more thoughtful and accessible.": "Es un proyecto independiente y en evolución. Mi objetivo es seguir aprendiendo, poniendo a prueba ideas y creando herramientas que hagan la resolución matemática más reflexiva y accesible.",
    "Mathematical thinking · Practice · Progress": "Pensamiento matemático · Práctica · Progreso",
    "Olympiad Intelligence home": "Inicio de Olympiad Intelligence",
    "Main navigation": "Navegación principal",
    "Illustration of a mathematics skill profile": "Ilustración de un perfil de habilidades matemáticas",
    "Omar Gadirli, founder of Olympiad Intelligence": "Omar Gadirli, fundador de Olympiad Intelligence",
    "Privacy Policy": "Política de privacidad",
    "Terms of Service": "Condiciones del servicio",
  },
  tr: {
    "This item is displayed in its source language ({language}). Run the translation step in the setup guide to create an English display text.": "Bu içerik kaynak dili olan {language} dilinde gösteriliyor. İngilizce metin oluşturmak için kurulum kılavuzundaki çeviri adımını çalıştır.",
    "Recorded: ": "Kaydedildi: ",
    "Solved": "Çözüldü",
    "Discrete": "Ayrık",
    "Combinatorics": "Kombinatorik",
    "Calculus": "Kalkülüs",
    "Discrete mathematics": "Ayrık matematik",
    "Choose language": "Dil seç",
    "Number theory": "Sayılar teorisi",
    "Reasoning": "Akıl yürütme",
    "Calculation": "Hesaplama",
    "Case analysis": "Durum analizi",
    "Email verified successfully.": "E-posta başarıyla doğrulandı.",
    "Account created. Check your email to verify your address before signing in.": "Hesap oluşturuldu. Giriş yapmadan önce adresini doğrulamak için e-postanı kontrol et.",
    "Your password has been reset. You can now sign in with your new password.": "Parolan sıfırlandı. Artık yeni parolanla giriş yapabilirsin.",
    "Email verification could not be completed.": "E-posta doğrulaması tamamlanamadı.",
    "A PERSONAL PRACTICE SPACE · BUILT AROUND MATHEMATICAL THINKING": "MATEMATİKSEL DÜŞÜNCE ODAKLI KİŞİSEL ÇALIŞMA ALANI",
    "ATTEMPTS": "DENEMELER",
    "Algebra": "Cebir",
    "Back to sign in": "Girişe dön",
    "Back to website": "Web sitesine dön",
    "Checking your verification link…": "Doğrulama bağlantın kontrol ediliyor…",
    "Continue to your account": "Hesabına devam et",
    "Could not save this attempt.": "Bu deneme kaydedilemedi.",
    "Difficulty estimate": "Tahmini zorluk",
    "Download card": "Kartı indir",
    "Email verified": "E-posta doğrulandı",
    "Geometry": "Geometri",
    "Go to sign in": "Girişe git",
    "MATHEMATICS · PERSONAL PROFILE": "MATEMATİK · KİŞİSEL PROFİL",
    "MathNet problem": "MathNet problemi",
    "New accounts begin with a neutral baseline. Recording a problem as solved or attempted updates the corresponding domain rating. Repeated submissions of the same problem are prevented so one task cannot inflate your score indefinitely.": "Yeni hesaplar tarafsız bir başlangıç puanıyla başlar. Bir problemi çözüldü veya denendi olarak kaydetmek ilgili alan puanını günceller. Tek bir görevin puanı sürekli artırmasını önlemek için aynı problem tekrar kaydedilemez.",
    "PERSONAL PROFILE": "KİŞİSEL PROFİL",
    "PROBLEM": "PROBLEM",
    "Problem figure": "Problem görseli",
    "Proof": "İspat",
    "Ratings are personal estimates from recorded practice, not official olympiad grades. New profiles begin from a neutral baseline and improve as evidence is collected.": "Puanlar, kaydedilen çalışmalara dayalı kişisel tahminlerdir; resmî olimpiyat notları değildir. Yeni profiller tarafsız bir başlangıç seviyesinden başlar ve veri toplandıkça gelişir.",
    "SAMPLE": "ÖRNEK",
    "SOLVED": "ÇÖZÜLDÜ",
    "Saving…": "Kaydediliyor…",
    "Search a competition, topic, or statement…": "Yarışma, konu veya problem metni ara…",
    "The source does not provide a text statement for this record.": "Kaynakta bu kayıt için problem metni bulunmuyor.",
    "Try another search or remove the domain filter. Your recorded problems remain in your profile history.": "Başka bir arama dene veya alan filtresini kaldır. Kaydettiğin problemler profil geçmişinde kalır.",
    "Verification link unavailable": "Doğrulama bağlantısı kullanılamıyor",
    "Verifying your email": "E-postan doğrulanıyor",
    "Welcome, ": "Hoş geldin, ",
    "Workspace": "Çalışma alanı",
    "Your mathematics, in focus.": "Matematik, odağında.",
    "personal practice index": "kişisel çalışma indeksi",
    "unknown": "bilinmiyor",
    "unseen matches": "görüntülenmemiş eşleşme",
    "Olympiad Intelligence is an independent educational technology project exploring how mathematics, programming, and data can make olympiad preparation more structured. It helps students discover problems, reflect on their skills, and make their practice more purposeful. Its indicators are learning tools, not official contest ratings.": "Olympiad Intelligence; matematik, programlama ve verinin olimpiyat hazırlığını nasıl daha planlı hâle getirebileceğini araştıran bağımsız bir eğitim teknolojisi projesidir. Öğrencilerin problemler keşfetmesine, becerileri üzerine düşünmesine ve daha amaçlı çalışmasına yardımcı olur. Göstergeleri öğrenme araçlarıdır, resmî yarışma puanları değildir.",
    "Olympiad Intelligence began with a simple observation: finding the right mathematical olympiad problems to practice is not always easy. Students need more than a large collection of questions — they need ways to understand difficulty, recognize patterns in their practice, and see where they can improve.": "Olympiad Intelligence basit bir gözlemle başladı: Çalışmak için doğru matematik olimpiyatı problemlerini bulmak her zaman kolay değil. Öğrencilerin büyük bir soru koleksiyonundan fazlasına; zorluğu anlamaya, çalışmalarındaki örüntüleri fark etmeye ve nerede gelişebileceklerini görmeye ihtiyaçları var.",
    "As a student interested in mathematics, programming, and artificial intelligence, I started building a different kind of practice environment. The project brings these interests together through problem data, analytical tools, and a developing skill model.": "Matematik, programlama ve yapay zekâyla ilgilenen bir öğrenci olarak farklı türde bir çalışma ortamı oluşturmaya başladım. Proje, problem verileri, analiz araçları ve geliştirilmekte olan bir beceri modeliyle bu ilgi alanlarını bir araya getiriyor.",
    "It is an independent, evolving project. My aim is to keep learning, testing ideas, and building tools that make mathematical problem-solving more thoughtful and accessible.": "Bu, bağımsız ve gelişmeye devam eden bir proje. Amacım öğrenmeyi, fikirleri sınamayı ve matematiksel problem çözmeyi daha düşünceli ve erişilebilir kılan araçlar geliştirmeyi sürdürmek.",
    "Mathematical thinking · Practice · Progress": "Matematiksel düşünme · Çalışma · İlerleme",
    "Olympiad Intelligence home": "Olympiad Intelligence ana sayfa",
    "Main navigation": "Ana navigasyon",
    "Illustration of a mathematics skill profile": "Matematik beceri profilinin görseli",
    "Omar Gadirli, founder of Olympiad Intelligence": "Olympiad Intelligence kurucusu Omar Gadirli",

    "Profile":"Profil",
    "Settings":"Ayarlar",
    "Open profile":"Profili aç",
    "YOUR PROFILE":"PROFİLİN",
    "Member since":"Üyelik tarihi",
    "Edit profile":"Profili düzenle",
    "Recorded as solved":"Çözüldü olarak kaydedilen",
    "Unique problems":"Farklı problemler",
    "Practice areas":"Çalışma alanları",
    "YOUR PRACTICE HISTORY":"ÇALIŞMA GEÇMİŞİN",
    "Recorded problems":"Kaydedilen problemler",
    "solved problems":"çözülen problem",
    "attempted problems":"denenen problem",
    "No solved problems yet":"Henüz çözdüğün problem yok",
    "No attempted problems yet":"Henüz denediğin problem yok",
    "Your recorded practice will appear here.":"Kaydettiğin çalışmalar burada görünecek.",
    "ACCOUNT PREFERENCES":"HESAP TERCİHLERİ",
    "Profile settings":"Profil ayarları",
    "Manage your profile details, Player Card and privacy preferences.":"Profil bilgilerini, Oyuncu Kartını ve gizlilik tercihlerini yönet.",
    "PROFILE IDENTITY":"PROFİL BİLGİLERİ",
    "Your profile":"Profilin",
    "Profile photo":"Profil fotoğrafı",
    "A square image works best. It will be cropped to a circle on your Player Card.":"Kare bir görsel önerilir. Oyuncu Kartında daire biçiminde kırpılır.",
    "Choose photo":"Fotoğraf seç",
    "Remove photo":"Fotoğrafı kaldır",
    "PNG, JPEG or WebP · up to 256 KB after compression":"PNG, JPEG veya WebP · sıkıştırmadan sonra en fazla 256 KB",
    "Display name":"Görünen ad",
    "Email changes are not available in profile settings.":"E-posta adresi profil ayarlarından değiştirilemez.",
    "About me":"Hakkımda",
    "Write a short introduction…":"Kendini kısaca tanıt…",
    "Show solved count on Player Card":"Çözülen problem sayısını Oyuncu Kartında göster",
    "Turn this off to hide the solved total from your card and its image export.":"Bu seçeneği kapatırsan çözülen problem sayısı kartında ve indirilen görselde gösterilmez.",
    "Your profile has been saved.":"Profilin kaydedildi.",
    "Your profile could not be saved.":"Profilin kaydedilemedi.",
    "The profile photo could not be prepared.":"Profil fotoğrafı hazırlanamadı.",
    "PRIVACY":"GİZLİLİK",
    "Location sharing":"Konum paylaşımı",
    "Enabled":"Açık",
    "Disabled":"Kapalı",
    "Share only an approximate area with the site administrator. Your coordinates are rounded on this device to an area of roughly 10 km and are removed automatically after 30 days. This is not live tracking.":"Site yöneticisiyle yalnızca yaklaşık konumunu paylaş. Koordinatların cihazında yaklaşık 10 km hassasiyetine yuvarlanır ve 30 gün sonra otomatik silinir. Canlı konum takibi yapılmaz.",
    "Share my approximate area":"Yaklaşık konumumu paylaş",
    "You can turn this off at any time. Turning it off removes your saved location.":"Bu özelliği istediğin zaman kapatabilirsin. Kapattığında kayıtlı konumun silinir.",
    "Updating…":"Güncelleniyor…",
    "Turn off":"Kapat",
    "Turn on":"Aç",
    "Location sharing has been turned off.":"Konum paylaşımı kapatıldı.",
    "Location sharing has been turned on.":"Konum paylaşımı açıldı.",
    "Browser permission and account sharing are separate. You must approve access in your browser when enabling location sharing. You can also revoke browser permission in your browser’s site settings.":"Tarayıcı izni ile hesap üzerinden konum paylaşımı ayrı ayarlardır. Paylaşımı açarken tarayıcıdan izin vermen gerekir. Tarayıcı iznini site ayarlarından da kaldırabilirsin.",
    "Use a PNG, JPEG or WebP image.":"PNG, JPEG veya WebP biçiminde bir görsel seç.",
    "Choose an image smaller than 6 MB.":"6 MB'tan küçük bir görsel seç.",
    "This browser does not support location sharing.":"Bu tarayıcı konum paylaşımını desteklemiyor.",
    "Location access is blocked in your browser settings. Nothing was shared.":"Tarayıcı ayarlarında konum erişimi engellenmiş. Hiçbir konum paylaşılmadı.",
    "Your approximate location is unavailable right now.":"Yaklaşık konumuna şu anda erişilemiyor.",
    "Your overall rating is a personal practice index based on your eight skill areas. It is not an official contest score or a comparison with other students.":"Genel puanın, sekiz çalışma alanına dayalı kişisel bir gelişim göstergesidir. Resmî bir yarışma puanı veya öğrenciler arası karşılaştırma değildir.",
    "Your profile is private. Other students cannot view it.":"Profilin gizlidir; diğer öğrenciler profilini göremez.",
    "Save changes":"Değişiklikleri kaydet",
  },
  az: {
    "This item is displayed in its source language ({language}). Run the translation step in the setup guide to create an English display text.": "Bu element mənbə dili olan {language} dilində göstərilir. İngilis dilində mətn yaratmaq üçün quraşdırma təlimatındakı tərcümə addımını icra et.",
    "Recorded: ": "Qeyd edildi: ",
    "Solved": "Həll edilib",
    "Discrete": "Diskret",
    "Combinatorics": "Kombinatorika",
    "Calculus": "Riyazi analiz",
    "Discrete mathematics": "Diskret riyaziyyat",
    "Choose language": "Dil seç",
    "Number theory": "Ədədlər nəzəriyyəsi",
    "Reasoning": "Məntiqi düşünmə",
    "Calculation": "Hesablama",
    "Case analysis": "Hal təhlili",
    "Email verified successfully.": "E-poçt uğurla təsdiqləndi.",
    "Account created. Check your email to verify your address before signing in.": "Hesab yaradıldı. Daxil olmamışdan əvvəl ünvanını təsdiqləmək üçün e-poçtunu yoxla.",
    "Your password has been reset. You can now sign in with your new password.": "Parolun sıfırlandı. İndi yeni parolunla daxil ola bilərsən.",
    "Email verification could not be completed.": "E-poçt təsdiqləməsini tamamlamaq mümkün olmadı.",
    "A PERSONAL PRACTICE SPACE · BUILT AROUND MATHEMATICAL THINKING": "ŞƏXSİ MƏŞQ MƏKANI · RİYAZİ DÜŞÜNCƏ ƏTRAFINDA QURULUB",
    "ATTEMPTS": "CƏHDLƏR",
    "Algebra": "Cəbr",
    "Back to sign in": "Girişə qayıt",
    "Back to website": "Veb-sayta qayıt",
    "Checking your verification link…": "Təsdiqləmə linki yoxlanılır…",
    "Continue to your account": "Hesabına davam et",
    "Could not save this attempt.": "Bu cəhdi yadda saxlamaq mümkün olmadı.",
    "Difficulty estimate": "Təxmini çətinlik",
    "Download card": "Kartı endir",
    "Email verified": "E-poçt təsdiqləndi",
    "Geometry": "Həndəsə",
    "Go to sign in": "Girişə keç",
    "MATHEMATICS · PERSONAL PROFILE": "RİYAZİYYAT · ŞƏXSİ PROFİL",
    "MathNet problem": "MathNet məsələsi",
    "New accounts begin with a neutral baseline. Recording a problem as solved or attempted updates the corresponding domain rating. Repeated submissions of the same problem are prevented so one task cannot inflate your score indefinitely.": "Yeni hesablar neytral başlanğıc göstəricisi ilə başlayır. Məsələni həll edilib və ya cəhd edilib kimi qeyd etmək uyğun sahənin reytinqini yeniləyir. Bir tapşırığın reytinqi süni şəkildə artırmaması üçün eyni məsələ təkrar qeydə alına bilmir.",
    "PERSONAL PROFILE": "ŞƏXSİ PROFİL",
    "PROBLEM": "MƏSƏLƏ",
    "Problem figure": "Məsələnin şəkli",
    "Proof": "İsbat",
    "Ratings are personal estimates from recorded practice, not official olympiad grades. New profiles begin from a neutral baseline and improve as evidence is collected.": "Reytinqlər qeydə alınmış məşqlərə əsaslanan şəxsi təxminlərdir, rəsmi olimpiada qiymətləri deyil. Yeni profillər neytral başlanğıcdan başlayır və məlumat toplandıqca inkişaf edir.",
    "SAMPLE": "NÜMUNƏ",
    "SOLVED": "HƏLL EDİLİB",
    "Saving…": "Yadda saxlanılır…",
    "Search a competition, topic, or statement…": "Yarış, mövzu və ya məsələ mətnini axtar…",
    "The source does not provide a text statement for this record.": "Mənbədə bu qeyd üçün məsələ mətni təqdim edilməyib.",
    "Try another search or remove the domain filter. Your recorded problems remain in your profile history.": "Başqa axtarış et və ya sahə filtrini sil. Qeyd etdiyin məsələlər profil tarixçəndə qalır.",
    "Verification link unavailable": "Təsdiqləmə linki əlçatan deyil",
    "Verifying your email": "E-poçtun təsdiqlənir",
    "Welcome, ": "Xoş gəlmisən, ",
    "Workspace": "İş sahəsi",
    "Your mathematics, in focus.": "Riyaziyyat, diqqət mərkəzində.",
    "personal practice index": "şəxsi məşq indeksi",
    "unknown": "naməlum",
    "unseen matches": "görülməmiş uyğunluq",
    "Olympiad Intelligence is an independent educational technology project exploring how mathematics, programming, and data can make olympiad preparation more structured. It helps students discover problems, reflect on their skills, and make their practice more purposeful. Its indicators are learning tools, not official contest ratings.": "Olympiad Intelligence riyaziyyat, proqramlaşdırma və verilənlərin olimpiada hazırlığını necə daha sistemli edə biləcəyini araşdıran müstəqil təhsil texnologiyası layihəsidir. Şagirdlərə məsələlər kəşf etməyə, bacarıqlarını dəyərləndirməyə və daha məqsədli məşq etməyə kömək edir. Göstəricilər öyrənmə vasitələridir, rəsmi yarış reytinqləri deyil.",
    "Olympiad Intelligence began with a simple observation: finding the right mathematical olympiad problems to practice is not always easy. Students need more than a large collection of questions — they need ways to understand difficulty, recognize patterns in their practice, and see where they can improve.": "Olympiad Intelligence sadə bir müşahidədən yarandı: məşq etmək üçün uyğun riyaziyyat olimpiadası məsələlərini tapmaq həmişə asan deyil. Şagirdlərə böyük sual toplusundan daha artığı — çətinliyi anlamaq, məşqlərindəki nümunələri görmək və hansı sahələrdə inkişaf edə biləcəklərini müəyyənləşdirmək lazımdır.",
    "As a student interested in mathematics, programming, and artificial intelligence, I started building a different kind of practice environment. The project brings these interests together through problem data, analytical tools, and a developing skill model.": "Riyaziyyat, proqramlaşdırma və süni intellektlə maraqlanan bir şagird kimi fərqli növ məşq mühiti qurmağa başladım. Layihə bu maraqları məsələ verilənləri, analitik alətlər və inkişaf etdirilən bacarıq modeli vasitəsilə bir araya gətirir.",
    "It is an independent, evolving project. My aim is to keep learning, testing ideas, and building tools that make mathematical problem-solving more thoughtful and accessible.": "Bu, müstəqil və inkişaf etməkdə olan layihədir. Məqsədim öyrənməyə, ideyaları sınaqdan keçirməyə və riyazi məsələ həllini daha düşünülmüş və əlçatan edən alətlər yaratmağa davam etməkdir.",
    "Mathematical thinking · Practice · Progress": "Riyazi düşüncə · Məşq · İrəliləyiş",
    "Olympiad Intelligence home": "Olympiad Intelligence ana səhifə",
    "Main navigation": "Əsas naviqasiya",
    "Illustration of a mathematics skill profile": "Riyazi bacarıq profilinin təsviri",
    "Omar Gadirli, founder of Olympiad Intelligence": "Olympiad Intelligence təsisçisi Omar Qədirli",

    "Profile":"Profil",
    "Settings":"Tənzimləmələr",
    "Open profile":"Profili aç",
    "YOUR PROFILE":"SƏNİN PROFİLİN",
    "Member since":"Qeydiyyat tarixi",
    "Edit profile":"Profili redaktə et",
    "Recorded as solved":"Həll edilib kimi qeydə alınıb",
    "Unique problems":"Unikal məsələlər",
    "Practice areas":"Məşq sahələri",
    "YOUR PRACTICE HISTORY":"MƏŞQ TARİXÇƏN",
    "Recorded problems":"Qeydə alınan məsələlər",
    "solved problems":"həll edilmiş məsələ",
    "attempted problems":"cəhd edilmiş məsələ",
    "No solved problems yet":"Hələ həll etdiyin məsələ yoxdur",
    "No attempted problems yet":"Hələ cəhd etdiyin məsələ yoxdur",
    "Your recorded practice will appear here.":"Qeyd etdiyin məşqlər burada görünəcək.",
    "ACCOUNT PREFERENCES":"HESAB TƏNZİMLƏMƏLƏRİ",
    "Profile settings":"Profil tənzimləmələri",
    "Manage your profile details, Player Card and privacy preferences.":"Profil məlumatlarını, Oyunçu kartını və məxfilik seçimlərini idarə et.",
    "PROFILE IDENTITY":"PROFİL MƏLUMATLARI",
    "Your profile":"Profilin",
    "Profile photo":"Profil şəkli",
    "A square image works best. It will be cropped to a circle on your Player Card.":"Kvadrat şəkil daha uyğundur. Oyunçu kartında dairəvi formada kəsiləcək.",
    "Choose photo":"Şəkil seç",
    "Remove photo":"Şəkli sil",
    "PNG, JPEG or WebP · up to 256 KB after compression":"PNG, JPEG və ya WebP · sıxıldıqdan sonra ən çox 256 KB",
    "Display name":"Görünən ad",
    "Email changes are not available in profile settings.":"E-poçt ünvanını profil tənzimləmələrindən dəyişmək mümkün deyil.",
    "About me":"Haqqımda",
    "Write a short introduction…":"Özün haqqında qısa məlumat yaz…",
    "Show solved count on Player Card":"Həll sayı Oyunçu kartında göstərilsin",
    "Turn this off to hide the solved total from your card and its image export.":"Bu seçimi söndürsən, həll sayı kartda və endirilən şəkldə göstərilməyəcək.",
    "Your profile has been saved.":"Profilin yadda saxlanıldı.",
    "Your profile could not be saved.":"Profili yadda saxlamaq mümkün olmadı.",
    "The profile photo could not be prepared.":"Profil şəklini hazırlamaq mümkün olmadı.",
    "PRIVACY":"MƏXFİLİK",
    "Location sharing":"Məkan paylaşımı",
    "Enabled":"Aktivdir",
    "Disabled":"Deaktivdir",
    "Share only an approximate area with the site administrator. Your coordinates are rounded on this device to an area of roughly 10 km and are removed automatically after 30 days. This is not live tracking.":"Sayt administratoru ilə yalnız təxmini məkanını paylaş. Koordinatlar cihazında təxminən 10 km dəqiqliyinə yuvarlaqlaşdırılır və 30 gündən sonra avtomatik silinir. Canlı izləmə aparılmır.",
    "Share my approximate area":"Təxmini məkanımı paylaş",
    "You can turn this off at any time. Turning it off removes your saved location.":"Bu funksiyanı istənilən vaxt söndürə bilərsən. Söndürdükdə saxlanılan məkan məlumatın silinir.",
    "Updating…":"Yenilənir…",
    "Turn off":"Söndür",
    "Turn on":"Aktiv et",
    "Location sharing has been turned off.":"Məkan paylaşımı söndürüldü.",
    "Location sharing has been turned on.":"Məkan paylaşımı aktivləşdirildi.",
    "Browser permission and account sharing are separate. You must approve access in your browser when enabling location sharing. You can also revoke browser permission in your browser’s site settings.":"Brauzer icazəsi ilə hesab üzərindən məkan paylaşımı ayrı tənzimləmələrdir. Paylaşımı aktiv edərkən brauzerdə icazə verməlisən. Brauzer icazəsini sayt parametrlərindən də ləğv edə bilərsən.",
    "Use a PNG, JPEG or WebP image.":"PNG, JPEG və ya WebP formatında şəkil seç.",
    "Choose an image smaller than 6 MB.":"6 MB-dan kiçik şəkil seç.",
    "This browser does not support location sharing.":"Bu brauzer məkan paylaşımını dəstəkləmir.",
    "Location access is blocked in your browser settings. Nothing was shared.":"Brauzer ayarlarında məkan icazəsi bloklanıb. Heç bir məkan paylaşılmayıb.",
    "Your approximate location is unavailable right now.":"Hazırda təxmini məkanını əldə etmək mümkün deyil.",
    "Your overall rating is a personal practice index based on your eight skill areas. It is not an official contest score or a comparison with other students.":"Ümumi reytinqin səkkiz məşq sahəsi üzrə şəxsi inkişaf göstəricisidir. Rəsmi yarış nəticəsi və ya şagirdlərarası müqayisə deyil.",
    "Your profile is private. Other students cannot view it.":"Profilin məxfidir və digər istifadəçilər onu görə bilməz.",
    "Save changes":"Dəyişiklikləri yadda saxla",
  },
  zh: {
    "This item is displayed in its source language ({language}). Run the translation step in the setup guide to create an English display text.": "此内容以其原始语言（{language}）显示。请按照设置指南中的翻译步骤生成英文文本。",
    "Recorded: ": "已记录：",
    "Solved": "已解决",
    "Discrete": "离散数学",
    "Combinatorics": "组合数学",
    "Calculus": "微积分",
    "Discrete mathematics": "离散数学",
    "Choose language": "选择语言",
    "Number theory": "数论",
    "Reasoning": "推理",
    "Calculation": "计算",
    "Case analysis": "分类讨论",
    "Email verified successfully.": "邮箱验证成功。",
    "Account created. Check your email to verify your address before signing in.": "账户已创建。请检查邮箱并完成验证后再登录。",
    "Your password has been reset. You can now sign in with your new password.": "密码已重置。现在可以使用新密码登录。",
    "Email verification could not be completed.": "无法完成邮箱验证。",
    "A PERSONAL PRACTICE SPACE · BUILT AROUND MATHEMATICAL THINKING": "围绕数学思维打造的个人练习空间",
    "ATTEMPTS": "尝试次数",
    "Algebra": "代数",
    "Back to sign in": "返回登录",
    "Back to website": "返回网站",
    "Checking your verification link…": "正在检查验证链接…",
    "Continue to your account": "继续进入账户",
    "Could not save this attempt.": "无法保存本次尝试。",
    "Difficulty estimate": "预估难度",
    "Download card": "下载卡片",
    "Email verified": "邮箱已验证",
    "Geometry": "几何",
    "Go to sign in": "前往登录",
    "MATHEMATICS · PERSONAL PROFILE": "数学 · 个人档案",
    "MathNet problem": "MathNet 题目",
    "New accounts begin with a neutral baseline. Recording a problem as solved or attempted updates the corresponding domain rating. Repeated submissions of the same problem are prevented so one task cannot inflate your score indefinitely.": "新账户从中性基准分开始。将题目标记为已解决或已尝试会更新相应领域的评分。系统会阻止重复提交同一道题，避免单道题无限提高分数。",
    "PERSONAL PROFILE": "个人档案",
    "PROBLEM": "题目",
    "Problem figure": "题目图示",
    "Proof": "证明",
    "Ratings are personal estimates from recorded practice, not official olympiad grades. New profiles begin from a neutral baseline and improve as evidence is collected.": "评分是根据练习记录得出的个人估算，并非官方奥赛成绩。新档案从中性基准开始，随着数据积累逐步完善。",
    "SAMPLE": "示例",
    "SOLVED": "已解决",
    "Saving…": "正在保存…",
    "Search a competition, topic, or statement…": "搜索竞赛、主题或题目陈述…",
    "The source does not provide a text statement for this record.": "该记录的来源未提供题目文字。",
    "Try another search or remove the domain filter. Your recorded problems remain in your profile history.": "请尝试其他搜索词或移除领域筛选。已记录的题目仍会保留在个人档案中。",
    "Verification link unavailable": "验证链接不可用",
    "Verifying your email": "正在验证邮箱",
    "Welcome, ": "欢迎，",
    "Workspace": "工作区",
    "Your mathematics, in focus.": "专注数学。",
    "personal practice index": "个人练习指数",
    "unknown": "未知",
    "unseen matches": "未见过的匹配题目",
    "Olympiad Intelligence is an independent educational technology project exploring how mathematics, programming, and data can make olympiad preparation more structured. It helps students discover problems, reflect on their skills, and make their practice more purposeful. Its indicators are learning tools, not official contest ratings.": "Olympiad Intelligence 是一个独立的教育科技项目，探索如何利用数学、编程和数据让奥赛备考更有条理。它帮助学生发现题目、反思自身能力，并更有目标地练习。平台指标仅供学习参考，并非官方竞赛评分。",
    "Olympiad Intelligence began with a simple observation: finding the right mathematical olympiad problems to practice is not always easy. Students need more than a large collection of questions — they need ways to understand difficulty, recognize patterns in their practice, and see where they can improve.": "Olympiad Intelligence 源于一个简单的观察：找到适合练习的数学奥赛题并不总是容易。学生需要的不只是大量题目，还需要理解难度、识别练习中的规律，并发现可以提升的方向。",
    "As a student interested in mathematics, programming, and artificial intelligence, I started building a different kind of practice environment. The project brings these interests together through problem data, analytical tools, and a developing skill model.": "作为一名对数学、编程和人工智能感兴趣的学生，我开始构建一种不同的练习环境。该项目通过题目数据、分析工具和持续完善的能力模型，将这些兴趣结合起来。",
    "It is an independent, evolving project. My aim is to keep learning, testing ideas, and building tools that make mathematical problem-solving more thoughtful and accessible.": "这是一个独立且不断发展的项目。我的目标是持续学习、验证想法，并构建让数学解题更有思考性、更易使用的工具。",
    "Mathematical thinking · Practice · Progress": "数学思维 · 练习 · 进步",
    "Olympiad Intelligence home": "Olympiad Intelligence 首页",
    "Main navigation": "主导航",
    "Illustration of a mathematics skill profile": "数学能力档案示意图",
    "Omar Gadirli, founder of Olympiad Intelligence": "Olympiad Intelligence 创始人 Omar Gadirli",
  },
  ru: {
    "This item is displayed in its source language ({language}). Run the translation step in the setup guide to create an English display text.": "Этот материал отображается на исходном языке ({language}). Чтобы создать английский текст, выполни шаг перевода из руководства по настройке.",
    "Recorded: ": "Записано: ",
    "Solved": "Решено",
    "Discrete": "Дискретная математика",
    "Combinatorics": "Комбинаторика",
    "Calculus": "Математический анализ",
    "Discrete mathematics": "Дискретная математика",
    "Choose language": "Выбрать язык",
    "Number theory": "Теория чисел",
    "Reasoning": "Рассуждение",
    "Calculation": "Вычисления",
    "Case analysis": "Разбор случаев",
    "Email verified successfully.": "Электронная почта успешно подтверждена.",
    "Account created. Check your email to verify your address before signing in.": "Аккаунт создан. Проверь почту и подтверди адрес перед входом.",
    "Your password has been reset. You can now sign in with your new password.": "Пароль сброшен. Теперь можно войти с новым паролем.",
    "Email verification could not be completed.": "Не удалось завершить подтверждение почты.",
    "A PERSONAL PRACTICE SPACE · BUILT AROUND MATHEMATICAL THINKING": "ЛИЧНОЕ ПРОСТРАНСТВО ДЛЯ ТРЕНИРОВОК · МАТЕМАТИЧЕСКОЕ МЫШЛЕНИЕ",
    "ATTEMPTS": "ПОПЫТКИ",
    "Algebra": "Алгебра",
    "Back to sign in": "Вернуться ко входу",
    "Back to website": "Вернуться на сайт",
    "Checking your verification link…": "Проверяем ссылку подтверждения…",
    "Continue to your account": "Перейти в аккаунт",
    "Could not save this attempt.": "Не удалось сохранить эту попытку.",
    "Difficulty estimate": "Оценка сложности",
    "Download card": "Скачать карточку",
    "Email verified": "Почта подтверждена",
    "Geometry": "Геометрия",
    "Go to sign in": "Перейти ко входу",
    "MATHEMATICS · PERSONAL PROFILE": "МАТЕМАТИКА · ЛИЧНЫЙ ПРОФИЛЬ",
    "MathNet problem": "Задача MathNet",
    "New accounts begin with a neutral baseline. Recording a problem as solved or attempted updates the corresponding domain rating. Repeated submissions of the same problem are prevented so one task cannot inflate your score indefinitely.": "Новые аккаунты начинают с нейтрального базового значения. Отметка задачи как решённой или предпринятой обновляет рейтинг соответствующей области. Повторная запись одной задачи запрещена, чтобы она не могла бесконечно повышать рейтинг.",
    "PERSONAL PROFILE": "ЛИЧНЫЙ ПРОФИЛЬ",
    "PROBLEM": "ЗАДАЧА",
    "Problem figure": "Рисунок к задаче",
    "Proof": "Доказательство",
    "Ratings are personal estimates from recorded practice, not official olympiad grades. New profiles begin from a neutral baseline and improve as evidence is collected.": "Рейтинги — личные оценки на основе записанных тренировок, а не официальные олимпийские баллы. Новые профили начинаются с нейтральной отметки и улучшаются по мере накопления данных.",
    "SAMPLE": "ПРИМЕР",
    "SOLVED": "РЕШЕНО",
    "Saving…": "Сохранение…",
    "Search a competition, topic, or statement…": "Поиск по соревнованию, теме или условию…",
    "The source does not provide a text statement for this record.": "Источник не содержит текстового условия для этой записи.",
    "Try another search or remove the domain filter. Your recorded problems remain in your profile history.": "Попробуй другой запрос или убери фильтр области. Записанные задачи останутся в истории профиля.",
    "Verification link unavailable": "Ссылка подтверждения недоступна",
    "Verifying your email": "Подтверждаем почту",
    "Welcome, ": "Добро пожаловать, ",
    "Workspace": "Рабочее пространство",
    "Your mathematics, in focus.": "Математика в центре внимания.",
    "personal practice index": "личный индекс тренировок",
    "unknown": "неизвестно",
    "unseen matches": "новые совпадения",
    "Olympiad Intelligence is an independent educational technology project exploring how mathematics, programming, and data can make olympiad preparation more structured. It helps students discover problems, reflect on their skills, and make their practice more purposeful. Its indicators are learning tools, not official contest ratings.": "Olympiad Intelligence — независимый образовательный технологический проект, изучающий, как математика, программирование и данные могут сделать подготовку к олимпиадам более системной. Он помогает ученикам находить задачи, анализировать свои навыки и заниматься целенаправленно. Его показатели — учебные инструменты, а не официальные рейтинги соревнований.",
    "Olympiad Intelligence began with a simple observation: finding the right mathematical olympiad problems to practice is not always easy. Students need more than a large collection of questions — they need ways to understand difficulty, recognize patterns in their practice, and see where they can improve.": "Olympiad Intelligence начался с простого наблюдения: найти подходящие математические олимпиадные задачи для тренировки не всегда легко. Ученикам нужна не просто большая коллекция задач — им важно понимать сложность, замечать закономерности в тренировках и видеть, где можно стать сильнее.",
    "As a student interested in mathematics, programming, and artificial intelligence, I started building a different kind of practice environment. The project brings these interests together through problem data, analytical tools, and a developing skill model.": "Будучи учеником, интересующимся математикой, программированием и искусственным интеллектом, я начал создавать другую среду для тренировок. Проект объединяет эти интересы с помощью данных о задачах, аналитических инструментов и развивающейся модели навыков.",
    "It is an independent, evolving project. My aim is to keep learning, testing ideas, and building tools that make mathematical problem-solving more thoughtful and accessible.": "Это независимый развивающийся проект. Моя цель — продолжать учиться, проверять идеи и создавать инструменты, которые делают решение математических задач более осмысленным и доступным.",
    "Mathematical thinking · Practice · Progress": "Математическое мышление · Практика · Прогресс",
    "Olympiad Intelligence home": "Главная Olympiad Intelligence",
    "Main navigation": "Основная навигация",
    "Illustration of a mathematics skill profile": "Иллюстрация профиля математических навыков",
    "Omar Gadirli, founder of Olympiad Intelligence": "Омар Гадирли, основатель Olympiad Intelligence",
  },
  fr: {
    "This item is displayed in its source language ({language}). Run the translation step in the setup guide to create an English display text.": "Cet élément est affiché dans sa langue source ({language}). Suivez l’étape de traduction du guide de configuration pour créer un texte en anglais.",
    "Recorded: ": "Enregistré : ",
    "Solved": "Résolu",
    "Discrete": "Discrètes",
    "Combinatorics": "Combinatoire",
    "Calculus": "Calcul",
    "Discrete mathematics": "Mathématiques discrètes",
    "Choose language": "Choisir la langue",
    "Number theory": "Théorie des nombres",
    "Reasoning": "Raisonnement",
    "Calculation": "Calcul",
    "Case analysis": "Analyse de cas",
    "Email verified successfully.": "Adresse e-mail vérifiée avec succès.",
    "Account created. Check your email to verify your address before signing in.": "Compte créé. Consultez votre e-mail pour vérifier l’adresse avant de vous connecter.",
    "Your password has been reset. You can now sign in with your new password.": "Votre mot de passe a été réinitialisé. Vous pouvez maintenant vous connecter avec le nouveau mot de passe.",
    "Email verification could not be completed.": "La vérification de l’e-mail n’a pas pu être terminée.",
    "A PERSONAL PRACTICE SPACE · BUILT AROUND MATHEMATICAL THINKING": "UN ESPACE PERSONNEL D’ENTRAÎNEMENT · AU CŒUR DE LA PENSÉE MATHÉMATIQUE",
    "ATTEMPTS": "TENTATIVES",
    "Algebra": "Algèbre",
    "Back to sign in": "Retour à la connexion",
    "Back to website": "Retour au site",
    "Checking your verification link…": "Vérification du lien…",
    "Continue to your account": "Continuer vers votre compte",
    "Could not save this attempt.": "Impossible d’enregistrer cette tentative.",
    "Difficulty estimate": "Difficulté estimée",
    "Download card": "Télécharger la carte",
    "Email verified": "E-mail vérifié",
    "Geometry": "Géométrie",
    "Go to sign in": "Aller à la connexion",
    "MATHEMATICS · PERSONAL PROFILE": "MATHÉMATIQUES · PROFIL PERSONNEL",
    "MathNet problem": "Problème MathNet",
    "New accounts begin with a neutral baseline. Recording a problem as solved or attempted updates the corresponding domain rating. Repeated submissions of the same problem are prevented so one task cannot inflate your score indefinitely.": "Les nouveaux comptes commencent avec une base neutre. Enregistrer un problème comme résolu ou tenté actualise la note du domaine correspondant. Les enregistrements répétés d’un même problème sont bloqués afin qu’une seule tâche ne puisse pas augmenter indéfiniment la note.",
    "PERSONAL PROFILE": "PROFIL PERSONNEL",
    "PROBLEM": "PROBLÈME",
    "Problem figure": "Illustration du problème",
    "Proof": "Démonstration",
    "Ratings are personal estimates from recorded practice, not official olympiad grades. New profiles begin from a neutral baseline and improve as evidence is collected.": "Les notes sont des estimations personnelles fondées sur les entraînements enregistrés, et non des résultats officiels d’olympiade. Les nouveaux profils commencent à un niveau neutre et évoluent avec les données.",
    "SAMPLE": "EXEMPLE",
    "SOLVED": "RÉSOLUS",
    "Saving…": "Enregistrement…",
    "Search a competition, topic, or statement…": "Rechercher un concours, un thème ou un énoncé…",
    "The source does not provide a text statement for this record.": "La source ne fournit aucun énoncé pour cet enregistrement.",
    "Try another search or remove the domain filter. Your recorded problems remain in your profile history.": "Essayez une autre recherche ou retirez le filtre de domaine. Les problèmes enregistrés restent dans votre historique.",
    "Verification link unavailable": "Lien de vérification indisponible",
    "Verifying your email": "Vérification de votre e-mail",
    "Welcome, ": "Bienvenue, ",
    "Workspace": "Espace de travail",
    "Your mathematics, in focus.": "Les mathématiques au centre.",
    "personal practice index": "indice personnel d’entraînement",
    "unknown": "inconnu",
    "unseen matches": "correspondances non vues",
    "Olympiad Intelligence is an independent educational technology project exploring how mathematics, programming, and data can make olympiad preparation more structured. It helps students discover problems, reflect on their skills, and make their practice more purposeful. Its indicators are learning tools, not official contest ratings.": "Olympiad Intelligence est un projet indépendant de technologie éducative qui explore comment les mathématiques, la programmation et les données peuvent structurer la préparation aux olympiades. Il aide les élèves à découvrir des problèmes, à réfléchir à leurs compétences et à s’entraîner avec davantage d’intention. Ses indicateurs sont des outils pédagogiques, pas des notes officielles.",
    "Olympiad Intelligence began with a simple observation: finding the right mathematical olympiad problems to practice is not always easy. Students need more than a large collection of questions — they need ways to understand difficulty, recognize patterns in their practice, and see where they can improve.": "Olympiad Intelligence est né d’un constat simple : trouver les bons problèmes d’olympiade mathématique à travailler n’est pas toujours facile. Les élèves ont besoin de plus qu’une grande collection de questions : ils doivent comprendre la difficulté, repérer des tendances dans leur pratique et voir où progresser.",
    "As a student interested in mathematics, programming, and artificial intelligence, I started building a different kind of practice environment. The project brings these interests together through problem data, analytical tools, and a developing skill model.": "En tant qu’élève passionné par les mathématiques, la programmation et l’intelligence artificielle, j’ai commencé à créer un environnement d’entraînement différent. Le projet réunit ces centres d’intérêt grâce aux données des problèmes, à des outils analytiques et à un modèle de compétences en développement.",
    "It is an independent, evolving project. My aim is to keep learning, testing ideas, and building tools that make mathematical problem-solving more thoughtful and accessible.": "C’est un projet indépendant en constante évolution. Mon objectif est de continuer à apprendre, à tester des idées et à créer des outils qui rendent la résolution de problèmes mathématiques plus réfléchie et accessible.",
    "Mathematical thinking · Practice · Progress": "Réflexion mathématique · Entraînement · Progrès",
    "Olympiad Intelligence home": "Accueil Olympiad Intelligence",
    "Main navigation": "Navigation principale",
    "Illustration of a mathematics skill profile": "Illustration d’un profil de compétences mathématiques",
    "Omar Gadirli, founder of Olympiad Intelligence": "Omar Gadirli, fondateur d’Olympiad Intelligence",
  },
  de: {
    "This item is displayed in its source language ({language}). Run the translation step in the setup guide to create an English display text.": "Dieser Eintrag wird in seiner Ausgangssprache ({language}) angezeigt. Führe den Übersetzungsschritt in der Einrichtungsanleitung aus, um einen englischen Text zu erstellen.",
    "Recorded: ": "Erfasst: ",
    "Solved": "Gelöst",
    "Discrete": "Diskrete Mathematik",
    "Combinatorics": "Kombinatorik",
    "Calculus": "Analysis",
    "Discrete mathematics": "Diskrete Mathematik",
    "Choose language": "Sprache auswählen",
    "Number theory": "Zahlentheorie",
    "Reasoning": "Schlussfolgern",
    "Calculation": "Berechnung",
    "Case analysis": "Fallunterscheidung",
    "Email verified successfully.": "E-Mail erfolgreich bestätigt.",
    "Account created. Check your email to verify your address before signing in.": "Konto erstellt. Bitte bestätige deine E-Mail-Adresse, bevor du dich anmeldest.",
    "Your password has been reset. You can now sign in with your new password.": "Dein Passwort wurde zurückgesetzt. Du kannst dich jetzt mit dem neuen Passwort anmelden.",
    "Email verification could not be completed.": "Die E-Mail-Bestätigung konnte nicht abgeschlossen werden.",
    "A PERSONAL PRACTICE SPACE · BUILT AROUND MATHEMATICAL THINKING": "EIN PERSÖNLICHER ÜBUNGSRAUM · MATHEMATISCHES DENKEN IM MITTELPUNKT",
    "ATTEMPTS": "VERSUCHE",
    "Algebra": "Algebra",
    "Back to sign in": "Zurück zur Anmeldung",
    "Back to website": "Zurück zur Website",
    "Checking your verification link…": "Bestätigungslink wird geprüft…",
    "Continue to your account": "Weiter zum Konto",
    "Could not save this attempt.": "Dieser Versuch konnte nicht gespeichert werden.",
    "Difficulty estimate": "Geschätzte Schwierigkeit",
    "Download card": "Karte herunterladen",
    "Email verified": "E-Mail bestätigt",
    "Geometry": "Geometrie",
    "Go to sign in": "Zur Anmeldung",
    "MATHEMATICS · PERSONAL PROFILE": "MATHEMATIK · PERSÖNLICHES PROFIL",
    "MathNet problem": "MathNet-Aufgabe",
    "New accounts begin with a neutral baseline. Recording a problem as solved or attempted updates the corresponding domain rating. Repeated submissions of the same problem are prevented so one task cannot inflate your score indefinitely.": "Neue Konten beginnen mit einem neutralen Ausgangswert. Wird eine Aufgabe als gelöst oder versucht erfasst, aktualisiert sich die Bewertung des entsprechenden Bereichs. Mehrfache Einträge derselben Aufgabe werden verhindert, damit eine einzelne Aufgabe die Punktzahl nicht unbegrenzt erhöht.",
    "PERSONAL PROFILE": "PERSÖNLICHES PROFIL",
    "PROBLEM": "AUFGABE",
    "Problem figure": "Aufgabenabbildung",
    "Proof": "Beweis",
    "Ratings are personal estimates from recorded practice, not official olympiad grades. New profiles begin from a neutral baseline and improve as evidence is collected.": "Bewertungen sind persönliche Schätzungen auf Basis dokumentierter Übungen und keine offiziellen Olympiadenoten. Neue Profile beginnen neutral und entwickeln sich mit zunehmenden Daten.",
    "SAMPLE": "BEISPIEL",
    "SOLVED": "GELÖST",
    "Saving…": "Wird gespeichert…",
    "Search a competition, topic, or statement…": "Nach Wettbewerb, Thema oder Aufgabenstellung suchen…",
    "The source does not provide a text statement for this record.": "Die Quelle enthält keine Aufgabenstellung für diesen Eintrag.",
    "Try another search or remove the domain filter. Your recorded problems remain in your profile history.": "Versuche eine andere Suche oder entferne den Bereichsfilter. Deine erfassten Aufgaben bleiben im Profilverlauf erhalten.",
    "Verification link unavailable": "Bestätigungslink nicht verfügbar",
    "Verifying your email": "E-Mail wird bestätigt",
    "Welcome, ": "Willkommen, ",
    "Workspace": "Arbeitsbereich",
    "Your mathematics, in focus.": "Mathematik im Fokus.",
    "personal practice index": "persönlicher Übungsindex",
    "unknown": "unbekannt",
    "unseen matches": "noch nicht bearbeitete Treffer",
    "Olympiad Intelligence is an independent educational technology project exploring how mathematics, programming, and data can make olympiad preparation more structured. It helps students discover problems, reflect on their skills, and make their practice more purposeful. Its indicators are learning tools, not official contest ratings.": "Olympiad Intelligence ist ein unabhängiges EdTech-Projekt, das untersucht, wie Mathematik, Programmierung und Daten die Olympiadevorbereitung strukturierter machen können. Es hilft Lernenden, Aufgaben zu entdecken, ihre Fähigkeiten zu reflektieren und gezielter zu üben. Die Indikatoren sind Lernwerkzeuge und keine offiziellen Wettbewerbsbewertungen.",
    "Olympiad Intelligence began with a simple observation: finding the right mathematical olympiad problems to practice is not always easy. Students need more than a large collection of questions — they need ways to understand difficulty, recognize patterns in their practice, and see where they can improve.": "Olympiad Intelligence begann mit einer einfachen Beobachtung: Die passenden Mathematik-Olympiadeaufgaben zum Üben zu finden, ist nicht immer leicht. Lernende brauchen mehr als eine große Aufgabensammlung – sie müssen Schwierigkeit verstehen, Muster in ihrem Training erkennen und sehen, wo sie sich verbessern können.",
    "As a student interested in mathematics, programming, and artificial intelligence, I started building a different kind of practice environment. The project brings these interests together through problem data, analytical tools, and a developing skill model.": "Als Schüler mit Interesse an Mathematik, Programmierung und künstlicher Intelligenz begann ich, eine andere Art von Übungsumgebung zu entwickeln. Das Projekt verbindet diese Interessen durch Aufgabendaten, Analysewerkzeuge und ein weiterentwickeltes Kompetenzmodell.",
    "It is an independent, evolving project. My aim is to keep learning, testing ideas, and building tools that make mathematical problem-solving more thoughtful and accessible.": "Es ist ein unabhängiges, sich weiterentwickelndes Projekt. Mein Ziel ist es, weiter zu lernen, Ideen zu testen und Werkzeuge zu entwickeln, die mathematisches Problemlösen durchdachter und zugänglicher machen.",
    "Mathematical thinking · Practice · Progress": "Mathematisches Denken · Übung · Fortschritt",
    "Olympiad Intelligence home": "Olympiad Intelligence Startseite",
    "Main navigation": "Hauptnavigation",
    "Illustration of a mathematics skill profile": "Illustration eines mathematischen Kompetenzprofils",
    "Omar Gadirli, founder of Olympiad Intelligence": "Omar Gadirli, Gründer von Olympiad Intelligence",
  },
};


const mockContestPrintTranslations: Partial<Record<LanguageCode, Dictionary>> = {
  es: {
    "Print / Save as PDF": "Imprimir / Guardar como PDF",
    "Use “Save as PDF” in the print dialog to download the paper.": "Usa «Guardar como PDF» en el diálogo de impresión para descargar el documento.",
    "Mock Contest — Question Paper": "Simulacro — Enunciado",
    "Time limit": "Tiempo disponible",
    "Write your answers on the separate answer sheets.": "Escribe tus respuestas en las hojas de respuestas separadas.",
    "Question": "Pregunta",
    "Source": "Fuente",
    "Answer Sheet": "Hoja de respuestas",
    "Student name": "Nombre del estudiante",
    "Write your complete proof or solution below.": "Escribe abajo la demostración o solución completa.",
    "Problem illustration": "Ilustración del problema"
  },
  tr: {
    "Print / Save as PDF": "Yazdır / PDF olarak kaydet",
    "Use “Save as PDF” in the print dialog to download the paper.": "Belgeyi indirmek için yazdırma penceresinde “PDF olarak kaydet” seçeneğini kullan.",
    "Mock Contest — Question Paper": "Deneme Sınavı — Soru Kitapçığı",
    "Time limit": "Süre",
    "Write your answers on the separate answer sheets.": "Cevaplarını ayrı cevap kâğıtlarına yaz.",
    "Question": "Soru",
    "Source": "Kaynak",
    "Answer Sheet": "Cevap Kâğıdı",
    "Student name": "Öğrenci adı",
    "Write your complete proof or solution below.": "Tam ispatını veya çözümünü aşağıya yaz.",
    "Problem illustration": "Problem görseli"
  },
  az: {
    "Print / Save as PDF": "Çap et / PDF kimi saxla",
    "Use “Save as PDF” in the print dialog to download the paper.": "Sənədi yükləmək üçün çap pəncərəsində “PDF kimi saxla” seçimini et.",
    "Mock Contest — Question Paper": "Sınaq imtahanı — Sual vərəqi",
    "Time limit": "Vaxt limiti",
    "Write your answers on the separate answer sheets.": "Cavablarını ayrıca cavab vərəqlərində yaz.",
    "Question": "Sual",
    "Source": "Mənbə",
    "Answer Sheet": "Cavab vərəqi",
    "Student name": "Şagirdin adı",
    "Write your complete proof or solution below.": "Tam isbatını və ya həllini aşağıda yaz.",
    "Problem illustration": "Məsələnin şəkli"
  },
  zh: {
    "Print / Save as PDF": "打印 / 保存为 PDF",
    "Use “Save as PDF” in the print dialog to download the paper.": "在打印对话框中选择“保存为 PDF”以下载试卷。",
    "Mock Contest — Question Paper": "模拟竞赛 — 试题",
    "Time limit": "考试时长",
    "Write your answers on the separate answer sheets.": "请在单独的答题纸上作答。",
    "Question": "题目",
    "Source": "来源",
    "Answer Sheet": "答题纸",
    "Student name": "学生姓名",
    "Write your complete proof or solution below.": "请在下方写出完整证明或解答。",
    "Problem illustration": "题目示意图"
  },
  ru: {
    "Print / Save as PDF": "Печать / Сохранить в PDF",
    "Use “Save as PDF” in the print dialog to download the paper.": "Чтобы скачать документ, выберите «Сохранить в PDF» в окне печати.",
    "Mock Contest — Question Paper": "Пробный тур — Условия задач",
    "Time limit": "Время",
    "Write your answers on the separate answer sheets.": "Записывайте ответы на отдельных бланках.",
    "Question": "Задача",
    "Source": "Источник",
    "Answer Sheet": "Бланк ответов",
    "Student name": "Имя участника",
    "Write your complete proof or solution below.": "Запишите полное доказательство или решение ниже.",
    "Problem illustration": "Иллюстрация к задаче"
  },
  fr: {
    "Print / Save as PDF": "Imprimer / Enregistrer en PDF",
    "Use “Save as PDF” in the print dialog to download the paper.": "Choisissez « Enregistrer en PDF » dans la fenêtre d’impression pour télécharger le document.",
    "Mock Contest — Question Paper": "Concours blanc — Énoncé",
    "Time limit": "Durée",
    "Write your answers on the separate answer sheets.": "Rédigez vos réponses sur les feuilles séparées.",
    "Question": "Question",
    "Source": "Source",
    "Answer Sheet": "Feuille de réponses",
    "Student name": "Nom de l’élève",
    "Write your complete proof or solution below.": "Rédigez la démonstration ou la solution complète ci-dessous.",
    "Problem illustration": "Illustration du problème"
  },
  de: {
    "Print / Save as PDF": "Drucken / Als PDF speichern",
    "Use “Save as PDF” in the print dialog to download the paper.": "Wähle im Druckdialog „Als PDF speichern“, um das Dokument herunterzuladen.",
    "Mock Contest — Question Paper": "Probeprüfung — Aufgabenblatt",
    "Time limit": "Bearbeitungszeit",
    "Write your answers on the separate answer sheets.": "Schreibe deine Antworten auf die separaten Antwortbögen.",
    "Question": "Aufgabe",
    "Source": "Quelle",
    "Answer Sheet": "Antwortbogen",
    "Student name": "Name des Teilnehmers",
    "Write your complete proof or solution below.": "Schreibe den vollständigen Beweis oder die Lösung unten auf.",
    "Problem illustration": "Aufgabenabbildung"
  }
};

const problemBankTranslations: Partial<Record<LanguageCode, Dictionary>> = {
  es: {
    "No questions match these filters.": "No hay problemas que coincidan con estos filtros.",
    "Search competitions": "Buscar competiciones",
    "Search by full name or abbreviation…": "Buscar por nombre completo o sigla…",
    "Type at least 2 characters.": "Escribe al menos 2 caracteres.",
    "No competitions found.": "No se encontraron competiciones.",
  },
  tr: {
    "No questions match these filters.": "Bu filtrelerle eşleşen soru bulunamadı.",
    "Search competitions": "Olimpiyatları ara",
    "Search by full name or abbreviation…": "Tam ada veya kısaltmaya göre ara…",
    "Type at least 2 characters.": "Aramak için en az 2 karakter gir.",
    "No competitions found.": "Olimpiyat bulunamadı.",
  },
  az: {
    "No questions match these filters.": "Bu filtrlərə uyğun məsələ tapılmadı.",
    "Search competitions": "Olimpiadaları axtar",
    "Search by full name or abbreviation…": "Tam ada və ya qısaltmaya görə axtar…",
    "Type at least 2 characters.": "Axtarış üçün ən azı 2 hərf daxil et.",
    "No competitions found.": "Olimpiada tapılmadı.",
  },
  zh: {
    "No questions match these filters.": "没有符合这些筛选条件的题目。",
    "Search competitions": "搜索竞赛",
    "Search by full name or abbreviation…": "按全名或缩写搜索…",
    "Type at least 2 characters.": "请输入至少 2 个字符。",
    "No competitions found.": "未找到竞赛。",
  },
  ru: {
    "No questions match these filters.": "Нет задач, соответствующих выбранным фильтрам.",
    "Search competitions": "Поиск олимпиад",
    "Search by full name or abbreviation…": "Поиск по полному названию или аббревиатуре…",
    "Type at least 2 characters.": "Введите не менее 2 символов.",
    "No competitions found.": "Олимпиады не найдены.",
  },
  fr: {
    "No questions match these filters.": "Aucune question ne correspond à ces filtres.",
    "Search competitions": "Rechercher des compétitions",
    "Search by full name or abbreviation…": "Rechercher par nom complet ou abréviation…",
    "Type at least 2 characters.": "Saisissez au moins 2 caractères.",
    "No competitions found.": "Aucune compétition trouvée.",
  },
  de: {
    "No questions match these filters.": "Keine Aufgaben entsprechen diesen Filtern.",
    "Search competitions": "Wettbewerbe suchen",
    "Search by full name or abbreviation…": "Nach vollständigem Namen oder Kürzel suchen…",
    "Type at least 2 characters.": "Gib mindestens 2 Zeichen ein.",
    "No competitions found.": "Keine Wettbewerbe gefunden.",
  },
};



const customProblemSetTranslations: Partial<Record<LanguageCode, Dictionary>> = {
  es: {
    "My sets":"Mis listas","My problem sets":"Mis conjuntos de problemas","Build focused practice lists using problems from the existing Problem Bank.":"Crea listas de práctica enfocadas con problemas del banco existente.","SAVED SETS":"CONJUNTOS GUARDADOS","PRIVATE WORKSPACE":"ESPACIO PRIVADO","Create a problem set":"Crear un conjunto","Private by default":"Privado por defecto","Set name":"Nombre del conjunto","Name your set":"Ponle un nombre al conjunto","Description (optional)":"Descripción (opcional)","What will you practise in this set?":"¿Qué practicarás en este conjunto?","Create set":"Crear conjunto","Your library":"Tu biblioteca","YOUR LIBRARY":"TU BIBLIOTECA","PROBLEMS":"PROBLEMAS","No problem sets yet.":"Aún no hay conjuntos.","Create your first set above, then add problems from the Problem Bank.":"Crea tu primer conjunto arriba y añade problemas del banco.","Select a set":"Selecciona un conjunto","Save changes":"Guardar cambios","Delete set":"Eliminar conjunto","Delete this problem set and all its saved entries?":"¿Eliminar este conjunto y todos sus problemas guardados?","ADD FROM PROBLEM BANK":"AÑADIR DEL BANCO","Find problems":"Buscar problemas","Search by title, competition, domain or ID…":"Buscar por título, competición, área o ID…","Searching…":"Buscando…","Search":"Buscar","Added":"Añadido","Add":"Añadir","Problems in this set":"Problemas en este conjunto","This set is empty. Search the Problem Bank above and add problems.":"Este conjunto está vacío. Busca problemas arriba y añádelos.","Remove":"Quitar","Problem set created.":"Conjunto creado.","Problem set updated.":"Conjunto actualizado.","Problem added to the set.":"Problema añadido al conjunto.","Problem removed from the set.":"Problema eliminado del conjunto.","Problem set deleted.":"Conjunto eliminado.","Could not load problem sets.":"No se pudieron cargar los conjuntos.","Could not load problems.":"No se pudieron cargar los problemas.","Could not save this problem set.":"No se pudo guardar el conjunto.","Could not update this problem set.":"No se pudo actualizar el conjunto.","Could not add this problem.":"No se pudo añadir el problema.","Could not remove this problem.":"No se pudo quitar el problema.","Could not delete this problem set.":"No se pudo eliminar el conjunto.","Problem set name must be between 3 and 80 characters.":"El nombre debe tener entre 3 y 80 caracteres.","Description must be 280 characters or fewer.":"La descripción no puede superar los 280 caracteres.","A problem set with this name already exists.":"Ya existe un conjunto con ese nombre.","This problem is already in the set.":"Este problema ya está en el conjunto.","A problem set can contain up to 250 problems.":"Un conjunto puede contener hasta 250 problemas.","Problem set not found.":"No se encontró el conjunto.","Problem not found in the Problem Bank.":"No se encontró el problema en el banco.","Problem not found in this set.":"No se encontró el problema en este conjunto.","Choose a valid Problem Bank problem.":"Elige un problema válido del banco.","PERSONAL PRACTICE":"PRÁCTICA PERSONAL","Your problem sets":"Tus conjuntos de problemas","Loading…":"Cargando…","Saving…":"Guardando…"
  },
  tr: {
    "My sets":"Listelerim","My problem sets":"Problem setlerim","Build focused practice lists using problems from the existing Problem Bank.":"Mevcut Problem Bank'teki sorularla odaklı çalışma listeleri oluştur.","SAVED SETS":"KAYITLI SETLER","PRIVATE WORKSPACE":"ÖZEL ALAN","Create a problem set":"Problem seti oluştur","Private by default":"Varsayılan olarak gizli","Set name":"Set adı","Name your set":"Setine bir ad ver","Description (optional)":"Açıklama (isteğe bağlı)","What will you practise in this set?":"Bu sette ne çalışacaksın?","Create set":"Set oluştur","YOUR LIBRARY":"KÜTÜPHANEN","PROBLEMS":"SORU","No problem sets yet.":"Henüz problem seti yok.","Create your first set above, then add problems from the Problem Bank.":"Yukarıdan ilk setini oluştur, ardından Problem Bank'ten sorular ekle.","Select a set":"Bir set seç","Save changes":"Değişiklikleri kaydet","Delete set":"Seti sil","Delete this problem set and all its saved entries?":"Bu set ve içindeki tüm sorular silinsin mi?","ADD FROM PROBLEM BANK":"PROBLEM BANK'TEN EKLE","Find problems":"Problem bul","Search by title, competition, domain or ID…":"Başlık, yarışma, alan veya ID ile ara…","Searching…":"Aranıyor…","Search":"Ara","Added":"Eklendi","Add":"Ekle","Problems in this set":"Bu setteki problemler","This set is empty. Search the Problem Bank above and add problems.":"Bu set boş. Yukarıdan Problem Bank'te ara ve soru ekle.","Remove":"Kaldır","Problem set created.":"Problem seti oluşturuldu.","Problem set updated.":"Problem seti güncellendi.","Problem added to the set.":"Problem sete eklendi.","Problem removed from the set.":"Problem setten kaldırıldı.","Problem set deleted.":"Problem seti silindi.","Could not load problem sets.":"Problem setleri yüklenemedi.","Could not load problems.":"Problemler yüklenemedi.","Could not save this problem set.":"Problem seti kaydedilemedi.","Could not update this problem set.":"Problem seti güncellenemedi.","Could not add this problem.":"Problem eklenemedi.","Could not remove this problem.":"Problem kaldırılamadı.","Could not delete this problem set.":"Problem seti silinemedi.","Problem set name must be between 3 and 80 characters.":"Set adı 3 ile 80 karakter arasında olmalı.","Description must be 280 characters or fewer.":"Açıklama en fazla 280 karakter olabilir.","A problem set with this name already exists.":"Bu adda bir problem seti zaten var.","This problem is already in the set.":"Bu problem sette zaten var.","A problem set can contain up to 250 problems.":"Bir sette en fazla 250 problem olabilir.","Problem set not found.":"Problem seti bulunamadı.","Problem not found in the Problem Bank.":"Problem Bank'te problem bulunamadı.","Problem not found in this set.":"Bu sette problem bulunamadı.","Choose a valid Problem Bank problem.":"Problem Bank'ten geçerli bir problem seç.","PERSONAL PRACTICE":"KİŞİSEL ÇALIŞMA","Your problem sets":"Problem setlerin","Loading…":"Yükleniyor…","Saving…":"Kaydediliyor…"
  },
  az: {
    "My sets":"Setlərim","My problem sets":"Mənim məsələ setlərim","Build focused practice lists using problems from the existing Problem Bank.":"Mövcud Problem Bank məsələlərindən istifadə edərək məqsədli çalışma siyahıları yarat.","SAVED SETS":"YARADILMIŞ SETLƏR","PRIVATE WORKSPACE":"ŞƏXSİ İŞ SAHƏSİ","Create a problem set":"Məsələ seti yarat","Private by default":"Standart olaraq şəxsidir","Set name":"Setin adı","Name your set":"Setə ad ver","Description (optional)":"Təsvir (məcburi deyil)","What will you practise in this set?":"Bu setdə hansı mövzuları çalışacaqsan?","Create set":"Set yarat","YOUR LIBRARY":"MƏNİM KİTABXANAM","PROBLEMS":"MƏSƏLƏ","No problem sets yet.":"Hələ məsələ seti yoxdur.","Create your first set above, then add problems from the Problem Bank.":"Əvvəlcə yuxarıda ilk setini yarat, sonra Problem Bank-dan məsələlər əlavə et.","Select a set":"Set seç","Save changes":"Dəyişiklikləri saxla","Delete set":"Seti sil","Delete this problem set and all its saved entries?":"Bu məsələ seti və içindəki bütün məsələlər silinsin?","ADD FROM PROBLEM BANK":"PROBLEM BANK-DAN ƏLAVƏ ET","Find problems":"Məsələləri tap","Search by title, competition, domain or ID…":"Başlıq, olimpiada, sahə və ya ID ilə axtar…","Searching…":"Axtarılır…","Search":"Axtar","Added":"Əlavə edilib","Add":"Əlavə et","Problems in this set":"Bu setdəki məsələlər","This set is empty. Search the Problem Bank above and add problems.":"Bu set boşdur. Yuxarıda Problem Bank-da axtar və məsələlər əlavə et.","Remove":"Sil","Problem set created.":"Məsələ seti yaradıldı.","Problem set updated.":"Məsələ seti yeniləndi.","Problem added to the set.":"Məsələ setə əlavə edildi.","Problem removed from the set.":"Məsələ setdən silindi.","Problem set deleted.":"Məsələ seti silindi.","Could not load problem sets.":"Məsələ setlərini yükləmək mümkün olmadı.","Could not load problems.":"Məsələləri yükləmək mümkün olmadı.","Could not save this problem set.":"Məsələ setini saxlamaq mümkün olmadı.","Could not update this problem set.":"Məsələ setini yeniləmək mümkün olmadı.","Could not add this problem.":"Məsələni əlavə etmək mümkün olmadı.","Could not remove this problem.":"Məsələni silmək mümkün olmadı.","Could not delete this problem set.":"Məsələ setini silmək mümkün olmadı.","Problem set name must be between 3 and 80 characters.":"Setin adı 3–80 simvol arasında olmalıdır.","Description must be 280 characters or fewer.":"Təsvir 280 simvoldan çox olmamalıdır.","A problem set with this name already exists.":"Bu adda məsələ seti artıq mövcuddur.","This problem is already in the set.":"Bu məsələ artıq setdə var.","A problem set can contain up to 250 problems.":"Bir setdə maksimum 250 məsələ ola bilər.","Problem set not found.":"Məsələ seti tapılmadı.","Problem not found in the Problem Bank.":"Problem Bank-da məsələ tapılmadı.","Problem not found in this set.":"Bu setdə məsələ tapılmadı.","Choose a valid Problem Bank problem.":"Problem Bank-dan düzgün məsələ seç.","PERSONAL PRACTICE":"FƏRDİ ÇALIŞMA","Your problem sets":"Məsələ setlərin","Loading…":"Yüklənir…","Saving…":"Saxlanılır…"
  },
  zh: {
    "My sets":"我的题集","My problem sets":"我的问题集","Build focused practice lists using problems from the existing Problem Bank.":"使用现有题库中的题目创建有针对性的练习列表。","SAVED SETS":"已保存题集","PRIVATE WORKSPACE":"私人空间","Create a problem set":"创建题集","Private by default":"默认设为私密","Set name":"题集名称","Name your set":"为题集命名","Description (optional)":"描述（可选）","What will you practise in this set?":"你将在此题集中练习什么？","Create set":"创建题集","YOUR LIBRARY":"我的题库","PROBLEMS":"道题","No problem sets yet.":"还没有题集。","Create your first set above, then add problems from the Problem Bank.":"先在上方创建题集，再从题库添加题目。","Select a set":"选择题集","Save changes":"保存更改","Delete set":"删除题集","Delete this problem set and all its saved entries?":"删除此题集及其中保存的所有题目？","ADD FROM PROBLEM BANK":"从题库添加","Find problems":"查找题目","Search by title, competition, domain or ID…":"按标题、竞赛、领域或 ID 搜索…","Searching…":"搜索中…","Search":"搜索","Added":"已添加","Add":"添加","Problems in this set":"此题集中的题目","This set is empty. Search the Problem Bank above and add problems.":"此题集为空。请在上方搜索并添加题目。","Remove":"移除","Problem set created.":"题集已创建。","Problem set updated.":"题集已更新。","Problem added to the set.":"题目已添加到题集。","Problem removed from the set.":"题目已从题集中移除。","Problem set deleted.":"题集已删除。","Could not load problem sets.":"无法加载题集。","Could not load problems.":"无法加载题目。","Could not save this problem set.":"无法保存题集。","Could not update this problem set.":"无法更新题集。","Could not add this problem.":"无法添加题目。","Could not remove this problem.":"无法移除题目。","Could not delete this problem set.":"无法删除题集。","Problem set name must be between 3 and 80 characters.":"题集名称必须为 3 至 80 个字符。","Description must be 280 characters or fewer.":"描述不能超过 280 个字符。","A problem set with this name already exists.":"已存在同名题集。","This problem is already in the set.":"此题目已在题集中。","A problem set can contain up to 250 problems.":"每个题集最多可包含 250 道题。","Problem set not found.":"未找到题集。","Problem not found in the Problem Bank.":"题库中未找到此题目。","Problem not found in this set.":"此题集内未找到此题目。","Choose a valid Problem Bank problem.":"请选择有效的题库题目。","PERSONAL PRACTICE":"个人练习","Your problem sets":"我的问题集","Loading…":"加载中…","Saving…":"保存中…"
  },
  ru: {
    "My sets":"Мои подборки","My problem sets":"Мои наборы задач","Build focused practice lists using problems from the existing Problem Bank.":"Создавайте тематические подборки из задач существующего банка.","SAVED SETS":"СОХРАНЁННЫЕ НАБОРЫ","PRIVATE WORKSPACE":"ЛИЧНОЕ ПРОСТРАНСТВО","Create a problem set":"Создать набор задач","Private by default":"По умолчанию закрыт","Set name":"Название набора","Name your set":"Назовите набор","Description (optional)":"Описание (необязательно)","What will you practise in this set?":"Что вы будете тренировать в этом наборе?","Create set":"Создать набор","YOUR LIBRARY":"ВАША БИБЛИОТЕКА","PROBLEMS":"ЗАДАЧ","No problem sets yet.":"Наборов задач пока нет.","Create your first set above, then add problems from the Problem Bank.":"Создайте первый набор выше, затем добавьте задачи из банка.","Select a set":"Выберите набор","Save changes":"Сохранить изменения","Delete set":"Удалить набор","Delete this problem set and all its saved entries?":"Удалить этот набор и все сохранённые в нём задачи?","ADD FROM PROBLEM BANK":"ДОБАВИТЬ ИЗ БАНКА","Find problems":"Найти задачи","Search by title, competition, domain or ID…":"Поиск по названию, олимпиаде, теме или ID…","Searching…":"Поиск…","Search":"Искать","Added":"Добавлено","Add":"Добавить","Problems in this set":"Задачи в наборе","This set is empty. Search the Problem Bank above and add problems.":"Набор пуст. Найдите задачи выше и добавьте их.","Remove":"Убрать","Problem set created.":"Набор создан.","Problem set updated.":"Набор обновлён.","Problem added to the set.":"Задача добавлена в набор.","Problem removed from the set.":"Задача удалена из набора.","Problem set deleted.":"Набор удалён.","Could not load problem sets.":"Не удалось загрузить наборы.","Could not load problems.":"Не удалось загрузить задачи.","Could not save this problem set.":"Не удалось сохранить набор.","Could not update this problem set.":"Не удалось обновить набор.","Could not add this problem.":"Не удалось добавить задачу.","Could not remove this problem.":"Не удалось убрать задачу.","Could not delete this problem set.":"Не удалось удалить набор.","Problem set name must be between 3 and 80 characters.":"Название должно содержать от 3 до 80 символов.","Description must be 280 characters or fewer.":"Описание не должно превышать 280 символов.","A problem set with this name already exists.":"Набор с таким названием уже существует.","This problem is already in the set.":"Эта задача уже есть в наборе.","A problem set can contain up to 250 problems.":"В одном наборе может быть не более 250 задач.","Problem set not found.":"Набор не найден.","Problem not found in the Problem Bank.":"Задача не найдена в банке.","Problem not found in this set.":"Задача не найдена в этом наборе.","Choose a valid Problem Bank problem.":"Выберите задачу из банка.","PERSONAL PRACTICE":"ЛИЧНАЯ ПРАКТИКА","Your problem sets":"Ваши наборы задач","Loading…":"Загрузка…","Saving…":"Сохранение…"
  },
  fr: {
    "My sets":"Mes listes","My problem sets":"Mes ensembles de problèmes","Build focused practice lists using problems from the existing Problem Bank.":"Créez des listes d’entraînement ciblées à partir de la banque de problèmes existante.","SAVED SETS":"ENSEMBLES ENREGISTRÉS","PRIVATE WORKSPACE":"ESPACE PRIVÉ","Create a problem set":"Créer un ensemble","Private by default":"Privé par défaut","Set name":"Nom de l’ensemble","Name your set":"Nommez votre ensemble","Description (optional)":"Description (facultatif)","What will you practise in this set?":"Que souhaitez-vous travailler dans cet ensemble ?","Create set":"Créer","YOUR LIBRARY":"VOTRE BIBLIOTHÈQUE","PROBLEMS":"PROBLÈMES","No problem sets yet.":"Aucun ensemble pour le moment.","Create your first set above, then add problems from the Problem Bank.":"Créez votre premier ensemble ci-dessus, puis ajoutez des problèmes de la banque.","Select a set":"Choisir un ensemble","Save changes":"Enregistrer","Delete set":"Supprimer l’ensemble","Delete this problem set and all its saved entries?":"Supprimer cet ensemble et tous les problèmes enregistrés ?","ADD FROM PROBLEM BANK":"AJOUTER DEPUIS LA BANQUE","Find problems":"Trouver des problèmes","Search by title, competition, domain or ID…":"Rechercher par titre, concours, domaine ou ID…","Searching…":"Recherche…","Search":"Rechercher","Added":"Ajouté","Add":"Ajouter","Problems in this set":"Problèmes de cet ensemble","This set is empty. Search the Problem Bank above and add problems.":"Cet ensemble est vide. Recherchez des problèmes ci-dessus et ajoutez-les.","Remove":"Retirer","Problem set created.":"Ensemble créé.","Problem set updated.":"Ensemble mis à jour.","Problem added to the set.":"Problème ajouté à l’ensemble.","Problem removed from the set.":"Problème retiré de l’ensemble.","Problem set deleted.":"Ensemble supprimé.","Could not load problem sets.":"Impossible de charger les ensembles.","Could not load problems.":"Impossible de charger les problèmes.","Could not save this problem set.":"Impossible d’enregistrer cet ensemble.","Could not update this problem set.":"Impossible de mettre à jour cet ensemble.","Could not add this problem.":"Impossible d’ajouter ce problème.","Could not remove this problem.":"Impossible de retirer ce problème.","Could not delete this problem set.":"Impossible de supprimer cet ensemble.","Problem set name must be between 3 and 80 characters.":"Le nom doit contenir de 3 à 80 caractères.","Description must be 280 characters or fewer.":"La description ne peut pas dépasser 280 caractères.","A problem set with this name already exists.":"Un ensemble portant ce nom existe déjà.","This problem is already in the set.":"Ce problème figure déjà dans l’ensemble.","A problem set can contain up to 250 problems.":"Un ensemble peut contenir jusqu’à 250 problèmes.","Problem set not found.":"Ensemble introuvable.","Problem not found in the Problem Bank.":"Problème introuvable dans la banque.","Problem not found in this set.":"Problème introuvable dans cet ensemble.","Choose a valid Problem Bank problem.":"Choisissez un problème valide de la banque.","PERSONAL PRACTICE":"ENTRAÎNEMENT PERSONNEL","Your problem sets":"Vos ensembles","Loading…":"Chargement…","Saving…":"Enregistrement…"
  },
  de: {
    "My sets":"Meine Sets","My problem sets":"Meine Aufgabensammlungen","Build focused practice lists using problems from the existing Problem Bank.":"Erstelle gezielte Übungslisten mit Aufgaben aus der vorhandenen Aufgabensammlung.","SAVED SETS":"GESPEICHERTE SETS","PRIVATE WORKSPACE":"PRIVATER BEREICH","Create a problem set":"Aufgabensammlung erstellen","Private by default":"Standardmäßig privat","Set name":"Name der Sammlung","Name your set":"Gib deiner Sammlung einen Namen","Description (optional)":"Beschreibung (optional)","What will you practise in this set?":"Was möchtest du mit dieser Sammlung üben?","Create set":"Sammlung erstellen","YOUR LIBRARY":"DEINE BIBLIOTHEK","PROBLEMS":"AUFGABEN","No problem sets yet.":"Noch keine Aufgabensammlungen.","Create your first set above, then add problems from the Problem Bank.":"Erstelle oben deine erste Sammlung und füge dann Aufgaben aus der Aufgabensammlung hinzu.","Select a set":"Sammlung auswählen","Save changes":"Änderungen speichern","Delete set":"Sammlung löschen","Delete this problem set and all its saved entries?":"Diese Sammlung und alle gespeicherten Aufgaben löschen?","ADD FROM PROBLEM BANK":"AUS DER AUFGABENSAMMLUNG HINZUFÜGEN","Find problems":"Aufgaben finden","Search by title, competition, domain or ID…":"Nach Titel, Wettbewerb, Bereich oder ID suchen…","Searching…":"Suche…","Search":"Suchen","Added":"Hinzugefügt","Add":"Hinzufügen","Problems in this set":"Aufgaben in dieser Sammlung","This set is empty. Search the Problem Bank above and add problems.":"Diese Sammlung ist leer. Suche oben nach Aufgaben und füge sie hinzu.","Remove":"Entfernen","Problem set created.":"Sammlung erstellt.","Problem set updated.":"Sammlung aktualisiert.","Problem added to the set.":"Aufgabe zur Sammlung hinzugefügt.","Problem removed from the set.":"Aufgabe aus der Sammlung entfernt.","Problem set deleted.":"Sammlung gelöscht.","Could not load problem sets.":"Sammlungen konnten nicht geladen werden.","Could not load problems.":"Aufgaben konnten nicht geladen werden.","Could not save this problem set.":"Sammlung konnte nicht gespeichert werden.","Could not update this problem set.":"Sammlung konnte nicht aktualisiert werden.","Could not add this problem.":"Aufgabe konnte nicht hinzugefügt werden.","Could not remove this problem.":"Aufgabe konnte nicht entfernt werden.","Could not delete this problem set.":"Sammlung konnte nicht gelöscht werden.","Problem set name must be between 3 and 80 characters.":"Der Name muss zwischen 3 und 80 Zeichen lang sein.","Description must be 280 characters or fewer.":"Die Beschreibung darf höchstens 280 Zeichen lang sein.","A problem set with this name already exists.":"Eine Sammlung mit diesem Namen existiert bereits.","This problem is already in the set.":"Diese Aufgabe ist bereits in der Sammlung.","A problem set can contain up to 250 problems.":"Eine Sammlung kann höchstens 250 Aufgaben enthalten.","Problem set not found.":"Sammlung nicht gefunden.","Problem not found in the Problem Bank.":"Aufgabe in der Aufgabensammlung nicht gefunden.","Problem not found in this set.":"Aufgabe in dieser Sammlung nicht gefunden.","Choose a valid Problem Bank problem.":"Wähle eine gültige Aufgabe aus der Aufgabensammlung.","PERSONAL PRACTICE":"PERSÖNLICHES TRAINING","Your problem sets":"Deine Aufgabensammlungen","Loading…":"Laden…","Saving…":"Speichern…"
  },
};


const communityCollectionsTranslations: Partial<Record<LanguageCode, Dictionary>> = {
  es: {
    "Community":"Comunidad","Community collections":"Colecciones de la comunidad","Browse, like and copy public problem sets into your own library.":"Explora, indica que te gustan y copia colecciones públicas en tu biblioteca.","SHARED BY THE COMMUNITY":"COMPARTIDO POR LA COMUNIDAD","PUBLIC COLLECTIONS":"COLECCIONES PÚBLICAS","PUBLIC COLLECTION":"COLECCIÓN PÚBLICA","Search collections":"Buscar colecciones","Search by title, description or problem…":"Buscar por título, descripción o problema…","Topic":"Tema","Any topic":"Cualquier tema","Competition":"Competición","Any competition":"Cualquier competición","Difficulty":"Dificultad","Any difficulty":"Cualquier dificultad","Easy":"Fácil","Intermediate":"Intermedia","Advanced":"Avanzada","Sort":"Ordenar","Most liked":"Más populares","Recently published":"Publicadas recientemente","Searching…":"Buscando…","No public collections match these filters.":"Ninguna colección pública coincide con estos filtros.","Try a broader search or a different filter.":"Prueba una búsqueda más amplia u otro filtro.","problems":"problemas","Created by":"Creada por","Average difficulty":"Dificultad media","View collection":"Ver colección","Like":"Me gusta","Copy to My Sets":"Copiar a Mis listas","Copied to My Sets.":"Copiada a Mis listas.","Report collection":"Denunciar colección","Reason":"Motivo","Spam or misleading":"Spam o engañosa","Copyright concern":"Problema de derechos de autor","Unsafe content":"Contenido no seguro","Harassment":"Acoso","Details (optional)":"Detalles (opcional)","Submit report":"Enviar denuncia","Report sent for review.":"Denuncia enviada para revisión.","Problems in this collection":"Problemas de esta colección","Open My Sets":"Abrir Mis listas","Visibility":"Visibilidad","Hidden by moderator":"Oculta por moderación","Private":"Privada","Public":"Pública","Publish collection":"Publicar colección","Make private":"Hacer privada","Your collection is now public.":"Tu colección ahora es pública.","Your collection is private.":"Tu colección ahora es privada.","Could not update collection visibility.":"No se pudo actualizar la visibilidad.","Community collections could not be loaded.":"No se pudieron cargar las colecciones.","This collection is no longer available.":"Esta colección ya no está disponible.","Sign in to like a collection.":"Inicia sesión para indicar que te gusta una colección.","Could not copy this collection.":"No se pudo copiar esta colección.","The report could not be submitted.":"No se pudo enviar la denuncia.","You already have an open report for this collection.":"Ya tienes una denuncia abierta para esta colección.","You have reached the daily collection-report limit.":"Has alcanzado el límite diario de denuncias de colecciones.","Close":"Cerrar","Loading…":"Cargando…","Saving…":"Guardando…","Submitting…":"Enviando…","Page":"Página","Previous":"Anterior","Next":"Siguiente"
  },
  tr: {
    "Community":"Topluluk","Community collections":"Topluluk koleksiyonları","Browse, like and copy public problem sets into your own library.":"Herkese açık problem setlerine göz at, beğen ve kendi kitaplığına kopyala.","SHARED BY THE COMMUNITY":"TOPLULUK TARAFINDAN PAYLAŞILDI","PUBLIC COLLECTIONS":"AÇIK KOLEKSİYONLAR","PUBLIC COLLECTION":"AÇIK KOLEKSİYON","Search collections":"Koleksiyon ara","Search by title, description or problem…":"Başlık, açıklama veya probleme göre ara…","Topic":"Konu","Any topic":"Tüm konular","Competition":"Yarışma","Any competition":"Tüm yarışmalar","Difficulty":"Zorluk","Any difficulty":"Tüm zorluklar","Easy":"Kolay","Intermediate":"Orta","Advanced":"İleri","Sort":"Sırala","Most liked":"En çok beğenilen","Recently published":"Son yayımlananlar","Searching…":"Aranıyor…","No public collections match these filters.":"Bu filtrelerle eşleşen açık koleksiyon yok.","Try a broader search or a different filter.":"Daha geniş bir arama veya farklı bir filtre dene.","problems":"problem","Created by":"Oluşturan","Average difficulty":"Ortalama zorluk","View collection":"Koleksiyonu görüntüle","Like":"Beğen","Copy to My Sets":"Setlerime kopyala","Copied to My Sets.":"Setlerime kopyalandı.","Report collection":"Koleksiyonu bildir","Reason":"Neden","Spam or misleading":"Spam veya yanıltıcı","Copyright concern":"Telif hakkı sorunu","Unsafe content":"Güvenli olmayan içerik","Harassment":"Taciz","Details (optional)":"Ayrıntılar (isteğe bağlı)","Submit report":"Bildirimi gönder","Report sent for review.":"Bildirim incelemeye gönderildi.","Problems in this collection":"Bu koleksiyondaki problemler","Open My Sets":"Setlerimi aç","Visibility":"Görünürlük","Hidden by moderator":"Moderatör tarafından gizlendi","Private":"Özel","Public":"Herkese açık","Publish collection":"Koleksiyonu yayımla","Make private":"Özel yap","Your collection is now public.":"Koleksiyonun artık herkese açık.","Your collection is private.":"Koleksiyonun özel.","Could not update collection visibility.":"Koleksiyon görünürlüğü güncellenemedi.","Community collections could not be loaded.":"Topluluk koleksiyonları yüklenemedi.","This collection is no longer available.":"Bu koleksiyon artık mevcut değil.","Sign in to like a collection.":"Koleksiyonu beğenmek için giriş yap.","Could not copy this collection.":"Bu koleksiyon kopyalanamadı.","The report could not be submitted.":"Bildirim gönderilemedi.","You already have an open report for this collection.":"Bu koleksiyon için zaten açık bir bildirimin var.","You have reached the daily collection-report limit.":"Günlük koleksiyon bildirim sınırına ulaştın.","Close":"Kapat","Loading…":"Yükleniyor…","Saving…":"Kaydediliyor…","Submitting…":"Gönderiliyor…","Page":"Sayfa","Previous":"Önceki","Next":"Sonraki"
  },
  az: {
    "Community":"İcma","Community collections":"İcma kolleksiyaları","Browse, like and copy public problem sets into your own library.":"İctimai məsələ setlərinə bax, bəyən və öz kitabxanana köçür.","SHARED BY THE COMMUNITY":"İCMA TƏRƏFİNDƏN PAYLAŞILIB","PUBLIC COLLECTIONS":"İCTİMAİ KOLLEKSİYALAR","PUBLIC COLLECTION":"İCTİMAİ KOLLEKSİYA","Search collections":"Kolleksiyalarda axtar","Search by title, description or problem…":"Başlıq, təsvir və ya məsələyə görə axtar…","Topic":"Mövzu","Any topic":"Bütün mövzular","Competition":"Olimpiada","Any competition":"Bütün olimpiadalar","Difficulty":"Çətinlik","Any difficulty":"Bütün çətinliklər","Easy":"Asan","Intermediate":"Orta","Advanced":"Çətin","Sort":"Sırala","Most liked":"Ən çox bəyənilən","Recently published":"Son dərc edilənlər","Searching…":"Axtarılır…","No public collections match these filters.":"Bu filtrlərə uyğun ictimai kolleksiya yoxdur.","Try a broader search or a different filter.":"Daha geniş axtarış və ya başqa filtr yoxla.","problems":"məsələ","Created by":"Yaradan","Average difficulty":"Orta çətinlik","View collection":"Kolleksiyaya bax","Like":"Bəyən","Copy to My Sets":"Setlərimə köçür","Copied to My Sets.":"Setlərimə köçürüldü.","Report collection":"Kolleksiyanı şikayət et","Reason":"Səbəb","Spam or misleading":"Spam və ya yanlış məlumat","Copyright concern":"Müəllif hüququ problemi","Unsafe content":"Təhlükəli məzmun","Harassment":"Təqib və təhqir","Details (optional)":"Əlavə məlumat (məcburi deyil)","Submit report":"Şikayəti göndər","Report sent for review.":"Şikayət baxış üçün göndərildi.","Problems in this collection":"Bu kolleksiyadakı məsələlər","Open My Sets":"Setlərimi aç","Visibility":"Görünürlük","Hidden by moderator":"Moderator tərəfindən gizlədilib","Private":"Şəxsi","Public":"İctimai","Publish collection":"Kolleksiyanı dərc et","Make private":"Şəxsi et","Your collection is now public.":"Kolleksiyan artıq ictimaidir.","Your collection is private.":"Kolleksiyan şəxsi edildi.","Could not update collection visibility.":"Kolleksiyanın görünürlüyünü yeniləmək mümkün olmadı.","Community collections could not be loaded.":"İcma kolleksiyalarını yükləmək mümkün olmadı.","This collection is no longer available.":"Bu kolleksiya artıq mövcud deyil.","Sign in to like a collection.":"Kolleksiyanı bəyənmək üçün daxil ol.","Could not copy this collection.":"Bu kolleksiyanı köçürmək mümkün olmadı.","The report could not be submitted.":"Şikayəti göndərmək mümkün olmadı.","You already have an open report for this collection.":"Bu kolleksiya barədə artıq açıq şikayətin var.","You have reached the daily collection-report limit.":"Gündəlik kolleksiya şikayəti limitinə çatmısan.","Close":"Bağla","Loading…":"Yüklənir…","Saving…":"Saxlanılır…","Submitting…":"Göndərilir…","Page":"Səhifə","Previous":"Əvvəlki","Next":"Növbəti"
  },
  zh: {
    "Community":"社区","Community collections":"社区题集","Browse, like and copy public problem sets into your own library.":"浏览、点赞公开题集，并将其复制到自己的题库。","SHARED BY THE COMMUNITY":"社区分享","PUBLIC COLLECTIONS":"公开题集","PUBLIC COLLECTION":"公开题集","Search collections":"搜索题集","Search by title, description or problem…":"按标题、描述或题目搜索…","Topic":"主题","Any topic":"所有主题","Competition":"竞赛","Any competition":"所有竞赛","Difficulty":"难度","Any difficulty":"所有难度","Easy":"简单","Intermediate":"中等","Advanced":"高级","Sort":"排序","Most liked":"最多点赞","Recently published":"最近发布","Searching…":"搜索中…","No public collections match these filters.":"没有符合这些筛选条件的公开题集。","Try a broader search or a different filter.":"请尝试更宽泛的搜索或其他筛选条件。","problems":"道题","Created by":"创建者","Average difficulty":"平均难度","View collection":"查看题集","Like":"点赞","Copy to My Sets":"复制到我的题集","Copied to My Sets.":"已复制到我的题集。","Report collection":"举报题集","Reason":"原因","Spam or misleading":"垃圾信息或误导内容","Copyright concern":"版权问题","Unsafe content":"不安全内容","Harassment":"骚扰","Details (optional)":"详情（可选）","Submit report":"提交举报","Report sent for review.":"举报已提交审核。","Problems in this collection":"此题集中的题目","Open My Sets":"打开我的题集","Visibility":"可见性","Hidden by moderator":"已被版主隐藏","Private":"私密","Public":"公开","Publish collection":"发布题集","Make private":"设为私密","Your collection is now public.":"你的题集现已公开。","Your collection is private.":"你的题集已设为私密。","Could not update collection visibility.":"无法更新题集可见性。","Community collections could not be loaded.":"无法加载社区题集。","This collection is no longer available.":"此题集已不可用。","Sign in to like a collection.":"登录后才能点赞。","Could not copy this collection.":"无法复制此题集。","The report could not be submitted.":"无法提交举报。","You already have an open report for this collection.":"你已举报过此题集，当前举报仍在处理中。","You have reached the daily collection-report limit.":"已达到每日题集举报上限。","Close":"关闭","Loading…":"加载中…","Saving…":"保存中…","Submitting…":"提交中…","Page":"页码","Previous":"上一页","Next":"下一页"
  },
  ru: {
    "Community":"Сообщество","Community collections":"Подборки сообщества","Browse, like and copy public problem sets into your own library.":"Просматривайте, отмечайте и копируйте открытые подборки задач в свою библиотеку.","SHARED BY THE COMMUNITY":"ОПУБЛИКОВАНО СООБЩЕСТВОМ","PUBLIC COLLECTIONS":"ОТКРЫТЫЕ ПОДБОРКИ","PUBLIC COLLECTION":"ОТКРЫТАЯ ПОДБОРКА","Search collections":"Поиск подборок","Search by title, description or problem…":"Поиск по названию, описанию или задаче…","Topic":"Тема","Any topic":"Любая тема","Competition":"Олимпиада","Any competition":"Любая олимпиада","Difficulty":"Сложность","Any difficulty":"Любая сложность","Easy":"Лёгкая","Intermediate":"Средняя","Advanced":"Сложная","Sort":"Сортировка","Most liked":"Популярные","Recently published":"Недавно опубликованные","Searching…":"Поиск…","No public collections match these filters.":"Нет открытых подборок, соответствующих фильтрам.","Try a broader search or a different filter.":"Попробуйте изменить запрос или фильтры.","problems":"задач","Created by":"Автор","Average difficulty":"Средняя сложность","View collection":"Открыть подборку","Like":"Нравится","Copy to My Sets":"Копировать в мои наборы","Copied to My Sets.":"Скопировано в мои наборы.","Report collection":"Пожаловаться на подборку","Reason":"Причина","Spam or misleading":"Спам или вводящая в заблуждение информация","Copyright concern":"Проблема с авторскими правами","Unsafe content":"Небезопасный контент","Harassment":"Травля","Details (optional)":"Подробности (необязательно)","Submit report":"Отправить жалобу","Report sent for review.":"Жалоба отправлена на проверку.","Problems in this collection":"Задачи в подборке","Open My Sets":"Открыть мои наборы","Visibility":"Видимость","Hidden by moderator":"Скрыто модератором","Private":"Приватная","Public":"Публичная","Publish collection":"Опубликовать подборку","Make private":"Сделать приватной","Your collection is now public.":"Подборка теперь публичная.","Your collection is private.":"Подборка теперь приватная.","Could not update collection visibility.":"Не удалось изменить видимость подборки.","Community collections could not be loaded.":"Не удалось загрузить подборки сообщества.","This collection is no longer available.":"Эта подборка больше недоступна.","Sign in to like a collection.":"Войдите, чтобы отметить подборку.","Could not copy this collection.":"Не удалось скопировать подборку.","The report could not be submitted.":"Не удалось отправить жалобу.","You already have an open report for this collection.":"У вас уже есть открытая жалоба на эту подборку.","You have reached the daily collection-report limit.":"Достигнут дневной лимит жалоб на подборки.","Close":"Закрыть","Loading…":"Загрузка…","Saving…":"Сохранение…","Submitting…":"Отправка…","Page":"Страница","Previous":"Назад","Next":"Далее"
  },
  fr: {
    "Community":"Communauté","Community collections":"Collections communautaires","Browse, like and copy public problem sets into your own library.":"Parcourez, aimez et copiez les collections publiques dans votre bibliothèque.","SHARED BY THE COMMUNITY":"PARTAGÉ PAR LA COMMUNAUTÉ","PUBLIC COLLECTIONS":"COLLECTIONS PUBLIQUES","PUBLIC COLLECTION":"COLLECTION PUBLIQUE","Search collections":"Rechercher des collections","Search by title, description or problem…":"Rechercher par titre, description ou problème…","Topic":"Sujet","Any topic":"Tous les sujets","Competition":"Concours","Any competition":"Tous les concours","Difficulty":"Difficulté","Any difficulty":"Toutes les difficultés","Easy":"Facile","Intermediate":"Intermédiaire","Advanced":"Avancée","Sort":"Trier","Most liked":"Les plus aimées","Recently published":"Récemment publiées","Searching…":"Recherche…","No public collections match these filters.":"Aucune collection publique ne correspond à ces filtres.","Try a broader search or a different filter.":"Essayez une recherche plus large ou un autre filtre.","problems":"problèmes","Created by":"Créée par","Average difficulty":"Difficulté moyenne","View collection":"Voir la collection","Like":"J’aime","Copy to My Sets":"Copier dans Mes listes","Copied to My Sets.":"Copiée dans Mes listes.","Report collection":"Signaler la collection","Reason":"Motif","Spam or misleading":"Spam ou contenu trompeur","Copyright concern":"Problème de droits d’auteur","Unsafe content":"Contenu dangereux","Harassment":"Harcèlement","Details (optional)":"Détails (facultatif)","Submit report":"Envoyer le signalement","Report sent for review.":"Signalement envoyé pour examen.","Problems in this collection":"Problèmes de cette collection","Open My Sets":"Ouvrir Mes listes","Visibility":"Visibilité","Hidden by moderator":"Masquée par la modération","Private":"Privée","Public":"Publique","Publish collection":"Publier la collection","Make private":"Rendre privée","Your collection is now public.":"Votre collection est maintenant publique.","Your collection is private.":"Votre collection est privée.","Could not update collection visibility.":"Impossible de modifier la visibilité.","Community collections could not be loaded.":"Impossible de charger les collections communautaires.","This collection is no longer available.":"Cette collection n’est plus disponible.","Sign in to like a collection.":"Connectez-vous pour aimer une collection.","Could not copy this collection.":"Impossible de copier cette collection.","The report could not be submitted.":"Impossible d’envoyer le signalement.","You already have an open report for this collection.":"Vous avez déjà un signalement ouvert pour cette collection.","You have reached the daily collection-report limit.":"Vous avez atteint la limite quotidienne de signalements.","Close":"Fermer","Loading…":"Chargement…","Saving…":"Enregistrement…","Submitting…":"Envoi…","Page":"Page","Previous":"Précédent","Next":"Suivant"
  },
  de: {
    "Community":"Community","Community collections":"Community-Sammlungen","Browse, like and copy public problem sets into your own library.":"Durchsuche, mag und kopiere öffentliche Aufgabensammlungen in deine Bibliothek.","SHARED BY THE COMMUNITY":"VON DER COMMUNITY GETEILT","PUBLIC COLLECTIONS":"ÖFFENTLICHE SAMMLUNGEN","PUBLIC COLLECTION":"ÖFFENTLICHE SAMMLUNG","Search collections":"Sammlungen suchen","Search by title, description or problem…":"Nach Titel, Beschreibung oder Aufgabe suchen…","Topic":"Thema","Any topic":"Alle Themen","Competition":"Wettbewerb","Any competition":"Alle Wettbewerbe","Difficulty":"Schwierigkeit","Any difficulty":"Alle Schwierigkeitsgrade","Easy":"Einfach","Intermediate":"Mittel","Advanced":"Fortgeschritten","Sort":"Sortieren","Most liked":"Am beliebtesten","Recently published":"Kürzlich veröffentlicht","Searching…":"Suche…","No public collections match these filters.":"Keine öffentlichen Sammlungen entsprechen diesen Filtern.","Try a broader search or a different filter.":"Versuche eine breitere Suche oder einen anderen Filter.","problems":"Aufgaben","Created by":"Erstellt von","Average difficulty":"Durchschnittliche Schwierigkeit","View collection":"Sammlung ansehen","Like":"Gefällt mir","Copy to My Sets":"In Meine Sets kopieren","Copied to My Sets.":"In Meine Sets kopiert.","Report collection":"Sammlung melden","Reason":"Grund","Spam or misleading":"Spam oder irreführend","Copyright concern":"Urheberrechtsproblem","Unsafe content":"Unsicherer Inhalt","Harassment":"Belästigung","Details (optional)":"Details (optional)","Submit report":"Meldung senden","Report sent for review.":"Meldung wurde zur Prüfung gesendet.","Problems in this collection":"Aufgaben in dieser Sammlung","Open My Sets":"Meine Sets öffnen","Visibility":"Sichtbarkeit","Hidden by moderator":"Vom Moderator verborgen","Private":"Privat","Public":"Öffentlich","Publish collection":"Sammlung veröffentlichen","Make private":"Privat machen","Your collection is now public.":"Deine Sammlung ist jetzt öffentlich.","Your collection is private.":"Deine Sammlung ist privat.","Could not update collection visibility.":"Sichtbarkeit konnte nicht aktualisiert werden.","Community collections could not be loaded.":"Community-Sammlungen konnten nicht geladen werden.","This collection is no longer available.":"Diese Sammlung ist nicht mehr verfügbar.","Sign in to like a collection.":"Melde dich an, um eine Sammlung zu mögen.","Could not copy this collection.":"Diese Sammlung konnte nicht kopiert werden.","The report could not be submitted.":"Die Meldung konnte nicht gesendet werden.","You already have an open report for this collection.":"Für diese Sammlung hast du bereits eine offene Meldung.","You have reached the daily collection-report limit.":"Du hast das tägliche Meldelimit für Sammlungen erreicht.","Close":"Schließen","Loading…":"Laden…","Saving…":"Speichern…","Submitting…":"Senden…","Page":"Seite","Previous":"Zurück","Next":"Weiter"
  },
};


const LanguageContext = createContext<LanguageContextValue | null>(null);

function languageFromPath(pathname: string): LanguageCode | null {
  const segment = pathname.split("/").filter(Boolean)[0];
  return LANGUAGES.some((item) => item.code === segment)
    ? segment as LanguageCode
    : null;
}

function readInitialLanguage(): LanguageCode {
  const pathLanguage = languageFromPath(window.location.pathname);
  if (pathLanguage) return pathLanguage;

  try {
    const saved = localStorage.getItem("oi-language");
    if (saved && LANGUAGES.some((item) => item.code === saved)) {
      return saved as LanguageCode;
    }
  } catch {
    // Storage can be unavailable in private browsing; English remains the fallback.
  }
  return "en";
}

function languagePath(pathname: string, language: LanguageCode): string {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length && LANGUAGES.some((item) => item.code === segments[0])) {
    segments[0] = language;
  } else {
    segments.unshift(language);
  }
  return "/" + segments.join("/");
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<LanguageCode>(readInitialLanguage);

  const setLanguage = (next: LanguageCode) => {
    setLanguageState(next);
    try {
      localStorage.setItem("oi-language", next);
    } catch {
      // The selection still applies for the current page session.
    }

    const nextPath = languagePath(window.location.pathname, next);
    window.history.pushState({}, "", nextPath + window.location.search + window.location.hash);
  };

  useEffect(() => {
    // Keep the language visible in the URL, including the default English locale.
    const currentPathLanguage = languageFromPath(window.location.pathname);
    if (currentPathLanguage !== language) {
      window.history.replaceState(
        {},
        "",
        languagePath(window.location.pathname, language) + window.location.search + window.location.hash,
      );
    }

    const selected = LANGUAGES.find((item) => item.code === language);
    document.documentElement.lang = selected?.htmlLang || "en";
    const localizedTitles: Record<LanguageCode, string> = {
      en: "Olympiad Intelligence | Think deeper. Go further.",
      es: "Olympiad Intelligence | Piensa más a fondo. Llega más lejos.",
      tr: "Olympiad Intelligence | Daha derin düşün. Daha ileri git.",
      az: "Olympiad Intelligence | Daha dərindən düşün. Daha irəli get.",
      zh: "Olympiad Intelligence | 深入思考，走得更远。",
      ru: "Olympiad Intelligence | Думай глубже. Достигай большего.",
      fr: "Olympiad Intelligence | Réfléchissez plus loin. Allez plus loin.",
      de: "Olympiad Intelligence | Denke tiefer. Gehe weiter.",
    };
    document.title = localizedTitles[language];

    try {
      localStorage.setItem("oi-language", language);
    } catch {
      // URL remains the durable language source when storage is unavailable.
    }
  }, [language]);

  useEffect(() => {
    const handlePopState = () => {
      const fromPath = languageFromPath(window.location.pathname);
      if (fromPath) {
        setLanguageState(fromPath);
        try {
          localStorage.setItem("oi-language", fromPath);
        } catch {
          // Ignore unavailable storage.
        }
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const value = useMemo<LanguageContextValue>(() => ({
    language,
    setLanguage,
    t: (text: string) => translations[language]?.[text] || mockContestPrintTranslations[language]?.[text] || extraTranslations[language]?.[text] || problemBankTranslations[language]?.[text] || notebookUiTranslations[language]?.[text] || notebookDrawingTranslations[language]?.[text] || workspaceUiTranslations[language]?.[text] || customProblemSetTranslations[language]?.[text] || communityCollectionsTranslations[language]?.[text] || text,
  }), [language]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error("useLanguage must be used inside LanguageProvider");
  return value;
}

function LanguageFlag({ code }: { code: LanguageCode }) {
  let artwork;

  switch (code) {
    case "en":
      artwork = (
        <>
          <rect width="36" height="36" fill="#17356d" />
          <path d="M0 0 36 36M36 0 0 36" stroke="#fff" strokeWidth="8" />
          <path d="M0 0 36 36M36 0 0 36" stroke="#c9273b" strokeWidth="3.6" />
          <path d="M18 0V36M0 18H36" stroke="#fff" strokeWidth="12" />
          <path d="M18 0V36M0 18H36" stroke="#c9273b" strokeWidth="6" />
        </>
      );
      break;
    case "es":
      artwork = (
        <>
          <rect width="36" height="36" fill="#aa151b" />
          <rect y="9" width="36" height="18" fill="#f1bf00" />
          <rect x="9" y="14" width="4" height="7" rx="0.8" fill="#aa151b" opacity=".8" />
        </>
      );
      break;
    case "tr":
      artwork = (
        <>
          <rect width="36" height="36" fill="#e30a17" />
          <circle cx="14.5" cy="18" r="8.5" fill="#fff" />
          <circle cx="18" cy="16" r="7" fill="#e30a17" />
          <path d="m25 11.8 1.8 4.2 4.6.3-3.5 2.9 1.1 4.4-4-2.4-4 2.4 1.1-4.4-3.5-2.9 4.6-.3Z" fill="#fff" />
        </>
      );
      break;
    case "az":
      artwork = (
        <>
          <rect width="36" height="12" fill="#00b5e2" />
          <rect y="12" width="36" height="12" fill="#ed2939" />
          <rect y="24" width="36" height="12" fill="#3f9c35" />
          <circle cx="15.5" cy="18" r="6.5" fill="#fff" />
          <circle cx="18.2" cy="16.5" r="5.4" fill="#ed2939" />
          <path d="m25 11.3 1.5 3.1 3.4.2-2.6 2.2.8 3.3-3.1-1.8-3.1 1.8.8-3.3-2.6-2.2 3.4-.2Z" fill="#fff" />
        </>
      );
      break;
    case "zh":
      artwork = (
        <>
          <rect width="36" height="36" fill="#de2910" />
          <path d="m10 5 2.1 5.4 5.7.2-4.5 3.4 1.6 5.5-4.9-3.2-4.8 3.2 1.5-5.5-4.4-3.4 5.6-.2Z" fill="#ffde00" />
          <path d="m22 7 .8 2 2.1.1-1.7 1.2.6 2-1.8-1.2-1.8 1.2.6-2-1.7-1.2 2.1-.1Z" fill="#ffde00" />
          <path d="m27 12 .8 2 2.1.1-1.7 1.2.6 2-1.8-1.2-1.8 1.2.6-2-1.7-1.2 2.1-.1Z" fill="#ffde00" />
          <path d="m26 20 .8 2 2.1.1-1.7 1.2.6 2-1.8-1.2-1.8 1.2.6-2-1.7-1.2 2.1-.1Z" fill="#ffde00" />
          <path d="m21 25 .8 2 2.1.1-1.7 1.2.6 2-1.8-1.2-1.8 1.2.6-2-1.7-1.2 2.1-.1Z" fill="#ffde00" />
        </>
      );
      break;
    case "ru":
      artwork = (
        <>
          <rect width="36" height="12" fill="#fff" />
          <rect y="12" width="36" height="12" fill="#0039a6" />
          <rect y="24" width="36" height="12" fill="#d52b1e" />
        </>
      );
      break;
    case "fr":
      artwork = (
        <>
          <rect width="12" height="36" fill="#0055a4" />
          <rect x="12" width="12" height="36" fill="#fff" />
          <rect x="24" width="12" height="36" fill="#ef4135" />
        </>
      );
      break;
    case "de":
      artwork = (
        <>
          <rect width="36" height="12" fill="#111" />
          <rect y="12" width="36" height="12" fill="#d00" />
          <rect y="24" width="36" height="12" fill="#ffce00" />
        </>
      );
      break;
  }

  return (
    <span className="oi-language-flag" aria-hidden="true">
      <svg viewBox="0 0 36 36" width="100%" height="100%" focusable="false">
        {artwork}
      </svg>
    </span>
  );
}

export function LanguageSwitcher({ closeDelayMs = 0 }: { closeDelayMs?: number }) {
  const { language, setLanguage, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<number | null>(null);
  const current = LANGUAGES.find((item) => item.code === language) || LANGUAGES[0];

  const cancelScheduledClose = () => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  const scheduleClose = () => {
    cancelScheduledClose();
    if (closeDelayMs <= 0) {
      setOpen(false);
      return;
    }
    closeTimer.current = window.setTimeout(() => {
      setOpen(false);
      closeTimer.current = null;
    }, closeDelayMs);
  };

  useEffect(() => () => {
    if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
  }, []);

  return (
    <div
      className={"oi-language-switcher" + (open ? " is-open" : "")}
      onMouseEnter={() => {
        cancelScheduledClose();
        setOpen(true);
      }}
      onMouseLeave={scheduleClose}
      onFocus={() => {
        cancelScheduledClose();
        setOpen(true);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) scheduleClose();
      }}
    >
      <button
        className="oi-language-trigger"
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          cancelScheduledClose();
          setOpen((value) => !value);
        }}
      >
        <span>{current.label}</span>
        <svg className="oi-language-chevron" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
          <path d="m3 4.5 3 3 3-3" />
        </svg>
      </button>
      <div className="oi-language-menu" role="menu" aria-label={t("Choose language")}>
        {LANGUAGES.map((item) => (
          <button
            className={"oi-language-option" + (item.code === language ? " is-current" : "")}
            type="button"
            role="menuitem"
            key={item.code}
            onClick={() => {
              cancelScheduledClose();
              setLanguage(item.code);
              setOpen(false);
            }}
          >
            <LanguageFlag code={item.code} />
            <span>{item.label}</span>
            {item.code === language && <span className="oi-language-check" aria-hidden="true">✓</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
