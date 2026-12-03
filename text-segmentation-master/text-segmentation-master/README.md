# Text Segmentation

A simple pre-project in python with the handwritten text segmentation module in c++.

### Requirements

* GCC/G++ 8+
* Python 3.7
* openCV 3+

### Run

``
python main.py -c -p
``

or 

``
python3 main.py -c -p
``


Specify an image

``
python main.py -c -p --image xxx.png
``

or

``
python3 main.py -c -p --image xxx.png
``

### Web app

The browser app in `web/` lets you upload an image, recognize English text in-browser, edit the result, and copy or download it. Choose handwriting for cursive notes (TrOCR with local line segmentation) or printed text (Tesseract.js). The handwriting path uses the browser-compatible ONNX `Xenova/trocr-small-handwritten` model, following the TrOCR-plus-line-segmentation approach in [Handwritten-Text-Recognition](https://github.com/harshit543/Handwritten-Text-Recognition). The image is not uploaded. An internet connection is needed to load the browser libraries and model files; about 65 MB of handwriting model files are downloaded on first use and cached by the browser. Results can still need proofreading. The app also includes a mobile-friendly camera upload, a saved light/dark theme toggle, and a creator page at `web/about.html`.

From the project root, start a local static server:

``
python -m http.server 8000
``

Then open `http://localhost:8000/web/`.

## Techniques

* Document Scanner
* Binarization with illumination compensation
* Line Segmentation with deslanting
* Word Segmentation

### Document Scanner

Process of detecting the predominant contour in the image and segment using a four-point transformation. [[ref]](https://www.pyimagesearch.com/2014/09/01/build-kick-ass-mobile-document-scanner-just-5-minutes/)

### Binarization

A technique for light compensation and sauvola binarization was applied, but others techniques was studied also.

* Implementation of the paper "Efficient Illumination Compensation Techniques for text images", Guillaume Lazzara and Thierry Géraud, 2014. [[ref]](https://github.com/fanyirobin/text-image-binarization)
* Niblack, Sauvola and Wolf binarizations. [[ref]](https://github.com/chriswolfvision/local_adaptive_binarization)

### Line Segmentation

* Implementation of the paper "A Statistical approach to line segmentation in handwritten documents", Manivannan Arivazhagan, Harish Srinivasan and Sargur Srihari, 2007. [[ref]](https://github.com/Samir55/Image2Lines)

* Deslanting image. [[ref]](https://github.com/githubharald/DeslantImg)

### Word Segmentation

* Implementation of the paper "Scale Space Technique for Word Segmentation in Handwritten Documents", R. Manmatha and N. Srimal, 1999. [[ref]](https://github.com/githubharald/WordSegmentation)

**Binary image**

<img src="https://github.com/arthurflor/handwritten-text-segmentation/blob/master/doc/results/003.png/003_2_binary.png" width="680">

**Image lines**

<img src="https://github.com/arthurflor/handwritten-text-segmentation/blob/master/doc/results/003.png/003_3_lines.png" width="680">

**First line/words segment**

<img src="https://github.com/arthurflor/handwritten-text-segmentation/blob/master/doc/results/003.png/003_4_summary_001.png" width="680">


