import React, { useEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";
import { styles } from "../styles";
import { navLinks } from "../constants";
import { logo, menu, close } from "../assets";

const DIPLOMA_DETAILS = {
  url: "https://bafybeihz7ja3t3zbhfounoomyb6ystzwbmnwasql6hvrtv6ucgwcuylfkm.ipfs.w3s.link/degree.pdf",
  title: "🎓 Penn State Diploma",
  downloadName: "utkarsh_diploma_pennstate.pdf",
};
const RESUME_DETAILS = {
  url: "https://bafybeic745q6m5utxaxdl5krxn7o4uul2mpjk7f75mtd3ysgl6bfniag64.ipfs.w3s.link/Resume.pdf",
  title: "📄 Resume",
  downloadName: "utkarsh_resume.pdf",
};

const Navbar = () => {
  const [active, setActive] = useState("");
  const [toggle, setToggle] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [pdfToShow, setPdfToShow] = useState(null);
  const [pdfLoaded, setPdfLoaded] = useState(false);
  const [pdfDoc, setPdfDoc] = useState(null);
  const [pageNum, setPageNum] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const canvasRef = useRef(null);
  const [isFullScreen, setIsFullScreen] = useState(true);
  const [rotation, setRotation] = useState(0);

  useEffect(() => {
    const handleScroll = () => {
      const scrollTop = window.scrollY;
      if (scrollTop > 100) setScrolled(true);
      else setScrolled(false);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    if (pdfDoc) {
      renderPage(pageNum);
    }
  }, [rotation, isFullScreen]);

  const handleNavLinkClick = (nav, event) => {
    event.preventDefault();
    if (nav.title === "Diploma") {
      setPdfToShow(DIPLOMA_DETAILS);
    } else if (nav.title === "Resume") {
      setPdfToShow(RESUME_DETAILS);
    }
    setActive(nav.title);
  };
  
  const renderPDF = async (url) => {
    try {
      const loadingTask = window.pdfjsLib.getDocument(url);
      const pdf = await loadingTask.promise;
      setPdfDoc(pdf);
      setPageCount(pdf.numPages);
      setPdfLoaded(true);
      renderPage(1);
    } catch (err) {
      console.error("Error loading PDF:", err);
    }
  };

  const loadAndRenderPDF = async (url) => {
    if (!window.pdfjsLib) {
      const script = document.createElement("script");
      script.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
      script.onload = () => {
        if (typeof pdfjsLib !== "undefined") {
          window.pdfjsLib = pdfjsLib;
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
          renderPDF(url);
        }
      };
      document.head.appendChild(script);
    } else {
      renderPDF(url);
    }
  };

  const renderPage = async (num) => {
    if (!pdfDoc || !canvasRef.current) return;
    try {
      const page = await pdfDoc.getPage(num);
      const outputScale = window.devicePixelRatio || 1;
      const viewport = page.getViewport({ scale: 1.5, rotation: rotation });
      const canvas = canvasRef.current;
      const context = canvas.getContext("2d");
      canvas.width = Math.floor(viewport.width * outputScale);
      canvas.height = Math.floor(viewport.height * outputScale);
      canvas.style.width = Math.floor(viewport.width) + "px";
      canvas.style.height = Math.floor(viewport.height) + "px";
      context.scale(outputScale, outputScale);
      await page.render({ canvasContext: context, viewport: viewport }).promise;
      setPageNum(num);
    } catch (err) {
      console.error("Error rendering page:", err);
    }
  };
  
  const handleRotation = () => setRotation((prev) => (prev + 90) % 360);
  const handleFullScreen = () => setIsFullScreen(!isFullScreen);
  const goToPrevPage = () => pageNum > 1 && renderPage(pageNum - 1);
  const goToNextPage = () => pageNum < pageCount && renderPage(pageNum + 1);

  const closePDFViewer = () => {
    setPdfToShow(null);
    setPdfLoaded(false);
    setPdfDoc(null);
    setPageNum(1);
    setPageCount(0);
    setRotation(0);
    setIsFullScreen(true); 
  };
  
  useEffect(() => {
    if (pdfToShow && !pdfLoaded) {
      loadAndRenderPDF(pdfToShow.url);
    }
  }, [pdfToShow]);

  return (
    <>
      <nav
        className={`${styles.paddingX} w-full flex items-center py-5 fixed top-0 z-20 ${
          scrolled ? "bg-primary" : "bg-transparent"
        }`}
      >
        <div className="w-full flex justify-between items-center max-w-7xl mx-auto">
          <Link
            to="/"
            className="flex items-center gap-2"
            onClick={() => {
              setActive("");
              window.scrollTo(0, 0);
            }}
          >
            <img src={logo} alt="logo" className="w-9 h-9 object-contain" />
            <p className="text-white text-[18px] font-bold cursor-pointer flex">
              Utkarsh &nbsp;
              <span className="sm:block hidden"> | Developer</span>
            </p>
          </Link>

          <ul className="list-none hidden sm:flex flex-row gap-10">
            {navLinks.map((nav) => (
              <li
                key={nav.id}
                className={`${active === nav.title ? "text-white" : "text-secondary"} hover:text-white text-[18px] font-medium cursor-pointer`}
              >
                <a
                  href={`#${nav.id}`}
                  onClick={(e) => {
                    if (nav.title === 'Diploma' || nav.title === 'Resume') {
                      handleNavLinkClick(nav, e);
                    } else {
                      // Allow default anchor behavior for other links
                      setActive(nav.title);
                    }
                  }}
                >
                  {nav.title}
                </a>
              </li>
            ))}
          </ul>
          
          <div className="sm:hidden flex flex-1 justify-end items-center">
            <img
              src={toggle ? close : menu}
              alt="menu"
              className="w-[28px] h-[28px] object-contain"
              onClick={() => setToggle(!toggle)}
            />
            <div
              className={`${!toggle ? "hidden" : "flex"} p-6 black-gradient absolute top-20 right-0 mx-4 my-2 min-w-[140px] z-10 rounded-xl`}
            >
              <ul className="list-none flex justify-end items-start flex-1 flex-col gap-4">
                {navLinks.map((nav) => (
                  <li
                    key={nav.id}
                    className={`font-poppins font-medium cursor-pointer text-[16px] ${active === nav.title ? "text-white" : "text-secondary"}`}
                  >
                    <a
                      href={`#${nav.id}`}
                      onClick={(e) => {
                        setToggle(false);
                        if (nav.title === 'Diploma' || nav.title === 'Resume') {
                           handleNavLinkClick(nav, e);
                        } else {
                           setActive(nav.title);
                        }
                      }}
                    >
                      {nav.title}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </nav>

      {pdfToShow && (
        <div className="fixed inset-0 bg-black bg-opacity-75 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div
            className={`bg-gray-900 flex flex-col relative transition-all duration-300 ${
              isFullScreen
                ? "w-screen h-screen max-w-full max-h-full rounded-none"
                : "rounded-lg max-w-4xl w-full max-h-[90vh]"
            }`}
          >
            <div className="sticky top-0 bg-gray-900 p-4 flex justify-between items-center border-b border-gray-700 z-10">
              <h3 className="text-white text-lg font-bold">{pdfToShow.title}</h3>
              <div className="flex items-center gap-4">
                <button onClick={handleFullScreen} className="text-white hover:text-blue-400 text-2xl font-bold" title="Toggle Fullscreen">⛶</button>
                <button onClick={closePDFViewer} className="text-white hover:text-red-400 text-2xl font-bold" title="Close">&times;</button>
              </div>
            </div>

            {/* Canvas Area */}
            <div className="p-6 flex-1 flex justify-center items-center bg-gray-800 overflow-auto">
              {!pdfLoaded ? (
                <div className="text-white text-center">Loading document...</div>
              ) : (
                <div className="relative">
                  <canvas ref={canvasRef} className="bg-white shadow-lg"></canvas>
                  <p className="absolute bottom-4 left-1/2 -translate-x-1/2 text-gray-500 text-xs pointer-events-none italic">
                    If document is blank, please toggle the full-screen button.
                  </p>
                </div>
              )}
            </div>

            {pdfLoaded && (
              <div className="p-4 bg-gray-800 border-t border-gray-700 flex flex-wrap justify-between items-center gap-4">
                <div className="text-white text-sm">Page {pageNum} of {pageCount}</div>
                <div className="flex gap-2">
                  <button onClick={goToPrevPage} disabled={pageNum <= 1} className="px-4 py-2 bg-gray-700 hover:bg-gray-600 disabled:opacity-50 text-white rounded text-sm">Prev</button>
                  <button onClick={goToNextPage} disabled={pageNum >= pageCount} className="px-4 py-2 bg-gray-700 hover:bg-gray-600 disabled:opacity-50 text-white rounded text-sm">Next</button>
                  <button onClick={handleRotation} className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded text-sm">Rotate ↻</button>
                  <a href={pdfToShow.url} download={pdfToShow.downloadName} className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded text-sm">Download PDF</a>
                </div>
                <div className="w-full text-center">
                  {pdfToShow.title.includes("Diploma") && (
                    <a href="https://www.registrar.psu.edu/graduation/diplomas/cediploma/validate" target="_blank" rel="noopener noreferrer" className="text-blue-400 text-xs underline hover:text-blue-300">
                      🔍 Validate this CeDiploma officially at Penn State
                    </a>
                  )}
                </div>
              </div>
            )}
            <div className="px-6 pb-4 text-center text-gray-400 text-xs bg-gray-800">
              Served via IPFS • Immutable • Verifiable • Decentralized
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default Navbar;