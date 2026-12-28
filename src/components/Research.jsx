import React from "react";
import { motion } from "framer-motion";

import { styles } from "../styles";
import { research } from "../constants";
import { SectionWrapper } from "../hoc";
import { textVariant } from "../utils/motion";

const Research = () => (
  <>
    <motion.div variants={textVariant()}>
      <p className={styles.sectionSubText}>What I have studied</p>
      <h2 className={styles.sectionHeadText}>Research.</h2>
    </motion.div>

    <div className='mt-10 grid md:grid-cols-2 gap-6'>
      {research.map((item, index) => (
        <div key={index} className='bg-tertiary rounded-2xl p-6'>
          <h3 className='text-white text-[20px] font-bold'>{item.title}</h3>
          <p className='mt-3 text-secondary text-[15px] leading-[26px]'>{item.description}</p>
          {item.link && (
            <a
              href={item.link}
              target='_blank'
              rel='noopener noreferrer'
              className='mt-4 inline-block text-white underline break-all'
            >
              {item.link.replace(/^https?:\/\//, "")}
            </a>
          )}
        </div>
      ))}
    </div>
  </>
);

export default SectionWrapper(Research, "research");
