import React from "react";
import { Tilt } from "react-tilt";
import { motion } from "framer-motion";

import { styles } from "../styles";
import { github, web } from "../assets";
import { SectionWrapper } from "../hoc";
import { projects } from "../constants";
import { fadeIn, textVariant } from "../utils/motion";

const tagColors = [
  "blue-text-gradient",
  "green-text-gradient",
  "pink-text-gradient",
  "orange-text-gradient",
];

const ProjectCard = ({
  index,
  name,
  description,
  tags,
  image,
  source_code_link,
}) => {
  const isGitHub = source_code_link.startsWith("https://github.com/");
  return (
    <motion.div
      variants={fadeIn("up", "spring", (index % 4) * 0.2, 0.75)}
      className="w-full sm:w-1/2 md:w-1/3 lg:w-1/4 xl:w-1/4 p-2"
    >
      <Tilt
        options={{
          max: 45,
          scale: 1,
          speed: 450,
        }}
        className="bg-tertiary p-5 rounded-2xl h-full"
      >
        <div className="relative w-full h-[230px]">
          {image ? (
            <img
              src={image}
              alt=""
              className="w-full h-full object-cover rounded-2xl"
            />
          ) : (
            <div
              aria-hidden="true"
              className="w-full h-full rounded-2xl violet-gradient bg-black-100 flex justify-center items-center p-4 text-center text-white font-black text-[26px] break-words"
            >
              {name}
            </div>
          )}

          {source_code_link && (
            <a
              href={source_code_link}
              target="_blank"
              rel="noopener noreferrer"
              className="absolute top-3 right-3 black-gradient w-10 h-10 rounded-full flex justify-center items-center"
            >
              <img
                src={isGitHub ? github : web}
                alt={isGitHub ? `${name} source code` : `Open ${name}`}
                className="w-1/2 h-1/2 object-contain"
              />
            </a>
          )}
        </div>

        <div className="mt-5 text-center">
          <h3 className="text-white font-bold text-[24px]">{name}</h3>
          <p className="mt-2 text-secondary text-[14px]">{description}</p>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {tags.map((tag, i) => (
            <p
              key={tag}
              className={`text-[14px] ${tagColors[i % tagColors.length]}`}
            >
              #{tag}
            </p>
          ))}
        </div>
      </Tilt>
    </motion.div>
  );
};

const Works = () => {
  return (
    <>
      <motion.div variants={textVariant()}>
        <p className={`${styles.sectionSubText} flex justify-center`}>My work</p>
        <h2 className={`${styles.sectionHeadText} flex justify-center`}>Projects.</h2>
      </motion.div>

      <div className="w-full flex">
        <motion.p
          variants={fadeIn("", "", 0.1, 1)}
          className="mt-3 text-secondary text-[17px] max-w-3xl leading-[30px] mx-auto"
        >
          Following projects showcase my skills and experience through
          real-world examples of my work. Each project is briefly described with
          links to code repositories where available. It reflects my ability to solve complex problems,
          work with different technologies, and manage projects effectively.
        </motion.p>
      </div>

      <div className="mt-8 flex flex-wrap justify-center">
        {projects.map((project, index) => (
          <ProjectCard key={`project-${index}`} index={index} {...project} />
        ))}
      </div>
    </>
  );
};

export default SectionWrapper(Works, "projects");