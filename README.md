# 🎧 pod-help – Live Hard-Word Explainer

A Chrome extension that automatically detects difficult English words in YouTube podcasts and explains them in real time using simple, understandable language.

## 💡 Problem Statement

While listening to English podcasts and YouTube videos, I often encounter unfamiliar or advanced English words. Pausing the video repeatedly to search for their meanings interrupts the listening experience.

I wanted to solve this problem by building a tool that explains difficult words automatically without requiring users to interrupt their videos.

## 🚀 Solution

**pod-help** is a Chrome extension that listens to YouTube podcast content, identifies difficult words, and displays their meanings and simplified explanations in a floating side panel.

It helps users improve their English vocabulary while continuing to enjoy their favourite podcasts.

## ✨ Features

- **Automatic Hard-Word Detection:** Identifies uncommon and advanced English words from podcast content.
- **Real-Time Explanations:** Displays word meanings and easy-to-understand explanations.
- **YouTube Sync:** Uses YouTube transcript and caption data to identify spoken words.
- **Live Microphone Mode:** Provides an alternative listening mode.
- **Adjustable Sensitivity:** Choose between Strict, Balanced, and Broad detection levels.
- **Floating Side Panel:** Displays detected words alongside the YouTube video.
- **Timestamp Navigation:** Jump back to the video location where a word was detected.
- **Listening Controls:** Pause or resume listening whenever needed.
- **Word History:** Displays recently detected words in the extension popup.

## 🛠️ Technologies Used

- HTML
- CSS
- JavaScript
- Chrome Extension APIs
- Chrome Manifest V3
- Dictionary API
- Datamuse API
- Wikipedia API

## 📂 Project Structure

```text
pod-help/
│
├── manifest.json
├── background.js
├── content.js
├── page-bridge.js
├── popup.html
├── popup.css
├── popup.js
├── sidepanel.css
└── icons/
```

## ⚙️ Installation

1. Clone this repository:

   ```bash
   git clone YOUR_REPOSITORY_URL
   ```

2. Open Google Chrome.

3. Navigate to:

   ```text
   chrome://extensions
   ```

4. Enable **Developer Mode**.

5. Click **Load unpacked**.

6. Select the downloaded `pod-help` project folder.

7. Open a YouTube podcast and start listening.

## 🎯 How It Works

1. The extension detects YouTube video content.
2. It retrieves available transcript or caption information.
3. It processes the spoken text and filters common words.
4. Difficult words are sent for meaning and explanation lookup.
5. The detected words appear in the floating side panel.
6. Users can revisit the corresponding video timestamps.

## 🎓 What I Learned

- Building Chrome extensions using Manifest V3.
- Working with JavaScript and browser APIs.
- Handling YouTube video transcripts and captions.
- Integrating external dictionary APIs.
- Implementing real-time text processing.
- Creating interactive browser interfaces.
- Solving a practical problem through software development.

## 🔮 Future Improvements

- Support for additional languages.
- Personal vocabulary collections.
- Vocabulary quizzes based on detected words.
- Improved contextual explanations.
- Exporting saved vocabulary for revision.

## 👩‍💻 Author

**Manogna**

Developed as a personal mini project to solve a real-world problem I encountered while listening to English podcasts.
