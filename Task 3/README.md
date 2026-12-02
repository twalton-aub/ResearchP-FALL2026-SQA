# Task 3 - Apply a Testing Tool to Find Generic Defects

## Objective
The objective of this task is to utilize fast-check to automatically generate and execute test cases for TypeScript functions within the executable repositories identified in Task 2.

## Files
- task3_v2.py - Main program that identifies TypeScript files, executes the testing program, and generates the CSV files.
- functionTester_v2.ts - Program that analyzes TypeScript functions and utilizes fast-check to generate test inputs.
- requirements.txt - Lists the requirements needed to execute the programs.
- package.json and package-lock.json - Contain the required Node.js dependencies.
- task3_results_v2.csv - Contains the results of the generated test cases.
- task3_skipped_v2.csv - Contains the files that could not be tested and the reasons for skipping them.

## Methodology
Retrieve the list of executable repositories from RUNNABLE.md, which was generated as part of Task 2.

Identify the TypeScript source files within each repository.

Analyze each file using the TypeScript compiler API to identify compatible functions, parameter types, and return types.

Utilize fast-check to generate test inputs for a selected function within each compatible file.

Execute the selected function in an isolated Node.js VM context and compare its returned value against the expected return type.

Record the results of each test case, including any errors or return type mismatches.

Generate CSV files containing the testing results and skipped files.

The program generates 10 test cases for functions with parameters and one test case for functions without parameters. A fixed seed of 42 is utilized for reproducibility.

## Setup and Execution
The original dataset from Task 1 and the RUNNABLE.md file from Task 2 are required to execute the programs.

The programs expect the following general directory structure:
<img width="276" height="234" alt="image" src="https://github.com/user-attachments/assets/b52c7fa8-00cb-408c-9184-9a42534115cf" />

The original dataset is not included in this GitHub repository.

Navigate to the directory containing the Task 3 programs and install the required Node.js dependencies:

- npm ci

To execute the testing program for the first three executable repositories:

- python3 task3_v2.py

To execute the testing program for all executable repositories:

- python3 task3_v2.py --all

The program utilizes checkpointing, allowing an interrupted execution to resume by executing the same command again.

To restart the testing process from the beginning:

- python3 task3_v2.py --all --reset

## Results
The generated testing results are provided in task3_results_v2.csv using the following format:

FilePath,TestCaseName,FunctionName,Status,ExpectedValue,ProvidedValue,ErrorMessage,FailureCategory,InputParamater

For functions containing multiple parameters, the test case entry is repeated for each parameter.

An additional CSV file, task3_skipped_v2.csv, contains the files that could not be tested and the reasons for skipping them.

(Further development is needed to improve testing coverage and support a wider range of TypeScript functions. Due to time constraints, further enhancements were not implemented.)

## Limitations
Some functions could not be tested due to unsupported parameter or return types, external dependencies, instance state, asynchronous execution, or other incompatible operations.

The current methodology primarily tests return type consistency and execution errors. Failed test cases represent potential defects that may require further investigation, while passed test cases do not necessarily indicate that a function is free of defects.
