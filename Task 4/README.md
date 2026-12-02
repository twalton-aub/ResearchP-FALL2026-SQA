# Task 4 - Apply a Testing Tool to Find Race Conditions

## Objective
The objective of this task is to utilize the scheduling capabilities of fast-check to automatically test for potential race conditions within the executable repositories identified in Task 2.

## Files
- task4_v2.py - Main program that coordinates the discovery and testing processes and generates the CSV files.
- discoverRaceTests.py - Program that identifies TypeScript source files within the executable repositories.
- discoverRaceTests.ts - Program that analyzes TypeScript files to identify potential race condition testing candidates.
- raceTester.ts - Program that executes the existing race condition testing adapters using fast-check.
- automaticRaceTester.ts - Program that automatically tests compatible implementations identified during the discovery process.
- race_adapters.json - Maps selected TypeScript source files to their corresponding testing adapters.
- race_adapters/ - Directory containing reusable race condition testing scenarios.
- requirements.txt - Lists the requirements needed to execute the programs.
- package.json and package-lock.json - Contain the required Node.js dependencies.
- task4_results_v2.csv - Contains the results of the race condition tests.
- task4_skipped_v2.csv - Contains the files without conclusive testing results and the reasons for skipping them.
- task4_review_v2.csv - Contains property failures that require further investigation.

## Methodology
Retrieve the list of executable repositories from RUNNABLE.md, which was generated as part of Task 2.

Identify the TypeScript source files within each repository.

Analyze each file using the TypeScript compiler API to identify classes and methods that may be compatible with the race condition testing methodology.

Identify compatible implementations, such as queues, sequencers, limiters, and asynchronous caches.

Utilize existing testing adapters and reusable testing scenarios to execute multiple asynchronous operations against the selected implementations.

Utilize the fast-check scheduler to manipulate the execution order of asynchronous operations.

Evaluate the results against expected properties, such as execution order, concurrency limits, completion of operations, and consistency of returned values.

Record the results of the tests, including property failures that may indicate potential race conditions.

Generate CSV files containing the testing results, skipped files, and property failures requiring further investigation.

The existing testing adapters utilize 10 test runs, while the automatically discovered compatible implementations utilize 50 test runs. A fixed seed of 42 is utilized for reproducibility.

## Setup and Execution
The original dataset from Task 1 and the RUNNABLE.md file from Task 2 are required to execute the programs.

The programs expect the following general directory structure:
<img width="157" height="287" alt="image" src="https://github.com/user-attachments/assets/ad3e3503-c469-4527-9adc-4699133c0997" />

The original dataset is not included in this GitHub repository.

The race_adapters.json file contains mappings between the original source files and their corresponding testing adapters. The source file paths within this file may need to be updated to match the location of the dataset on the system being used.

Navigate to the directory containing the Task 4 programs and install the required Node.js dependencies:

- npm ci

To execute the race condition testing program for all executable repositories:

- python3 task4_v2.py

The main program automatically performs candidate discovery, executes the existing testing adapters, executes the automatically discovered compatible tests, and generates the CSV files.

The testing program may utilize dependencies from the original repositories. Having the repositories prepared (downloaded) as part of Task 2 is recommended for reproducing the testing results. Implementations with missing dependencies are recorded as skipped.

## Results
The generated testing results are provided in task4_results_v2.csv using the following format:

FilePath,Found,Location,ObservedConsequence

A value of N indicates that no race condition was observed during the executed tests. A confirmed race condition would be represented by Y, along with its location and observed consequence.

An additional CSV file, task4_skipped_v2.csv, contains the files without conclusive testing results and the reasons for skipping them.

The task4_review_v2.csv file contains property failures that require further investigation before being classified as race conditions.

A total of 67 repositories containing 15,389 TypeScript files were screened. The discovery process identified 30 potentially compatible classes across 19 source files.

Five source files were successfully tested, with no race conditions observed during the executed tests.

## Limitations
Some implementations could not be tested due to missing dependencies, unsupported implementation patterns, incompatible interfaces, or the requirement of a VS Code extension host environment.

The current methodology is limited to implementations with compatible testing scenarios and does not dynamically test every TypeScript source file.

Property failures are currently recorded for further investigation rather than automatically classified as confirmed race conditions.

The absence of an observed race condition does not necessarily indicate that an implementation is free of race conditions.

(Further development is needed to improve testing coverage, but additional enhancements could not be completed within the available time.)
