import React from "react";
import { FaHome, FaPhone, FaMailBulk, FaGlobe } from "react-icons/fa";
import { DiGithubBadge } from "react-icons/di";
import { SectionWrapper } from "../hoc";
import { contact, lastUpdated } from "../constants";

const updatedOn = new Date(lastUpdated).toLocaleDateString("en-US", {
  dateStyle: "medium",
  timeZone: "UTC",
});
const withoutScheme = (url) => url.replace(/^https?:\/\/(www\.)?/, "");

const Footer = () => {
  return (
    <div className="bg-gray-800 py-16 rounded-3xl relative"> 
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center">
          <p className="text-center text-white">
            Welcome to my portfolio website! My name is <a href={contact.linkedin} target="_blank" rel="noopener noreferrer">{contact.fullName}</a>.
            I studied Computer Science at <a href="https://www.psu.edu/" target="_blank" rel="noopener noreferrer">The Pennsylvania State University</a>.
            My contacts are listed below.
          </p>
        </div>
        <br />
        <div className="flex flex-col items-center">
          <div className="text-center">
            <div className="flex flex-col items-center">
              <FaHome className="text-white mr-2" size={20} />
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(contact.location)}`} target="_blank" rel="noopener noreferrer" className="text-white text-center">{contact.location}</a>
            </div>
            <div className="flex flex-col items-center">
              <FaMailBulk className="text-white mr-2" size={20} />
              <a href={`mailto:${contact.email}`} className="text-white text-center">{contact.email}</a>
            </div>

            <div className="flex flex-col items-center">
              <FaPhone className="text-white mr-2" size={20} />
              <h4 className="text-white text-center">{contact.phone}</h4>
            </div>
            <div className="flex flex-col items-center">
              <DiGithubBadge className="text-white mr-2" size={20} />
              <a href={contact.github} target="_blank" className="text-white text-center" rel="noopener noreferrer">{withoutScheme(contact.github)}</a>
            </div>
            {contact.website && (
              <div className="flex flex-col items-center">
                <FaGlobe className="text-white mr-2" size={20} />
                <a href={contact.website} target="_blank" className="text-white text-center" rel="noopener noreferrer">{withoutScheme(contact.website)}</a>
              </div>
            )}
            <div className="flex flex-col items-center">
              <div><h2 className="text-white">Last Updated: {updatedOn}</h2></div>
              <div><h4 className="text-white">{contact.note}</h4></div>
              <a href="/admin/" className="text-secondary">Edit site</a>
            </div>
            <div className="absolute bottom-0 left-0">
              <a href="https://www.youtube.com/@javascriptmastery" target="_blank" rel="noopener noreferrer"> Credit: Adrian - JavaScript Mastery</a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SectionWrapper(Footer, "footer");
